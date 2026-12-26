import { io, type Socket } from 'socket.io-client';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance, monitorEventLoopDelay, createHistogram } from 'node:perf_hooks';
import { expandFrame, GAMES, type Snapshot } from '../packages/shared/src/index';
import { makeServer } from '../apps/server/src/app';

const roomCount = Number(process.env.LOAD_ROOMS || 10),
  playerCount = Number(process.env.LOAD_PLAYERS || 6),
  seconds = Number(process.env.LOAD_SECONDS || 60);
const game = process.env.LOAD_GAME;
if (game && !GAMES.some(kind => kind === game)) throw new Error('Invalid LOAD_GAME');
const compact = process.env.LOAD_COMPACT !== '0';
const cosmetics = process.env.LOAD_COSMETICS === '1';
// Exercise both new free skins and every non-default dance/trail combination.
const look = (seat: number, room: number) => ({
  skin: seat % 2 ? 'orbit' : 'ember',
  flair: 1 + ((room * playerCount + seat) % 15),
});
if (
  !Number.isInteger(roomCount) ||
  roomCount < 1 ||
  roomCount > 100 ||
  !Number.isInteger(playerCount) ||
  playerCount < 2 ||
  playerCount > 6 ||
  !Number.isFinite(seconds) ||
  seconds < 5
)
  throw new Error('Invalid load configuration');
let server: Awaited<ReturnType<typeof makeServer>> | undefined,
  url = process.env.LOAD_URL;
const clients: Socket[] = [],
  latencies: number[] = [];
let snapshots = 0,
  liveFrames = 0,
  cosmeticChecks = 0,
  errors = 0,
  disconnects = 0,
  completed = 0;
const completedRooms = new Set<number>();
const finished = new Map<string, Map<string, number>>();
const confirmed = new Set<string>();
let stopping = false;
const lastUpdates = new Map<Socket, number>();
const gaps = createHistogram();
const serverGaps = createHistogram();
let stalls = 0,
  maxGap = 0,
  peakRss = 0;
function checkResults(content: string) {
  const seen = new Set<string>();
  for (const line of content.split('\n')) {
    if (!line.trim()) continue;
    const result = JSON.parse(line).result as Snapshot;
    const id = result.matchId;
    if (!id || seen.has(id)) throw Error('Missing or duplicate stored match ID');
    seen.add(id);
    const expected = finished.get(id);
    if (!expected) continue;
    const scores = new Map(result.players.filter((p) => p.playing).map((p) => [p.id, p.score]));
    if (
      scores.size !== playerCount ||
      expected.size !== playerCount ||
      [...expected].some(([key, value]) => scores.get(key) !== value)
    )
      throw Error('Stored standings did not match the final snapshot');
  }
  for (const id of finished.keys()) {
    if (!seen.has(id)) throw Error('Finished match was not saved');
  }
  return finished.size;
}
const lag = monitorEventLoopDelay({ resolution: 20 });
lag.enable();
async function command(socket: Socket, data: Record<string, unknown>) {
  const start = performance.now();
  const result = await socket.timeout(5000).emitWithAck('command', { id: randomUUID(), ...data });
  latencies.push(performance.now() - start);
  if (!result.ok) throw new Error(result.error);
  return result;
}
try {
  if (!url) {
    process.env.MAX_ROOMS = String(roomCount);
    process.env.MAX_CONNECTIONS_PER_IP = String(Math.max(60, roomCount * playerCount * 2));
    process.env.DATA_DIR = await mkdtemp(join(tmpdir(), 'chaos-load-'));
    server = await makeServer({
      store: { uri: '', dataDir: process.env.DATA_DIR, production: false },
    });
    await new Promise<void>((resolve) => server!.http.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${(server.http.address() as { port: number }).port}`;
  }
  console.log(`Testing ${roomCount} rooms × ${playerCount} players for ${seconds}s at ${url}`);
  for (let r = 0; r < roomCount; r++) {
    const crew: Socket[] = [];
    let code = '';
    for (let p = 0; p < playerCount; p++) {
      const response = await fetch(`${url}/api/session`, { method: 'POST' });
      if (!response.ok) throw new Error(`Session failed ${response.status}`);
      const cookie = response.headers.getSetCookie()[0].split(';')[0];
      const socket = io(url, {
        auth: { smokeTest: true, compact: compact ? 1 : 0 },
        extraHeaders: { Cookie: cookie },
        transports: ['websocket'],
        autoConnect: false,
      });
      clients.push(socket);
      crew.push(socket);
      let last = 0,
        state: Snapshot | undefined,
        seq = 0;
      const isolated = () => state?.smokeTest === true;
      const receive = (value: Snapshot) => {
        const now = performance.now();
        if (cosmetics && value.phase === 'playing') {
          for (const player of value.players) {
            const expected = look(player.color, r);
            cosmeticChecks++;
            if (player.flair !== expected.flair || player.skin !== expected.skin) errors++;
          }
        }
        if (state) {
          const gap = now - last;
          maxGap = Math.max(gap, maxGap);
          if (gap > 5000) stalls++;
          if (
            state.phase === 'playing' &&
            value.phase === 'playing' &&
            value.matchId === state.matchId &&
            value.round === state.round
          ) {
            gaps.record(Math.max(1, Math.round(gap * 1000)));
            serverGaps.record(Math.max(1, (value.serverTime - state.serverTime) * 1000));
          }
        }
        last = now;
        lastUpdates.set(socket, now);
        if (
          !stopping &&
          p === 0 &&
          value.phase === 'finished' &&
          value.matchId &&
          !finished.has(value.matchId)
        ) {
          finished.set(
            value.matchId,
            new Map(value.players.filter((x) => x.playing).map((x) => [x.id, x.score])),
          );
        }
        state = value;
        snapshots++;
      };
      socket.on('snapshot', receive);
      socket.on('frame', frame => {
        liveFrames++;
        receive(expandFrame(frame));
      });
      socket.on('connect_error', () => errors++);
      await new Promise<void>((resolve, reject) => {
        socket.once('connect', () => resolve());
        socket.once('connect_error', reject);
        socket.connect();
      });
      if (p === 0)
        code = (
          await command(socket, {
            type: 'create',
            name: `Host ${r}`,
            ...(cosmetics ? look(p, r) : { skin: 'classic' }),
            training: false,
          })
        ).code;
      else await command(socket, {
        type: 'join', code, name: `Player ${p}`,
        ...(cosmetics ? look(p, r) : { skin: 'sprout' }),
      });
      await command(socket, { type: 'ready', ready: true });
      if (!isolated()) throw new Error('Deploy unranked test rooms before running load tests');
      const inputTimer = setInterval(() => {
        if (state && socket.connected)
          socket.volatile.emit('input', {
            x: Math.sin(Date.now() / 1200 + p),
            y: Math.cos(Date.now() / 1400 + r),
            seq: ++seq,
            matchId: state.matchId,
            round: state.round,
          });
      }, 50);
      socket.once('disconnect', () => {
        clearInterval(inputTimer);
        disconnects++;
      });
      if (p === 0) {
        let lastCompleted: string | null = null;
        socket.on('snapshot', async (value: Snapshot) => {
          if (
            value.phase === 'finished' &&
            value.matchId &&
            finished.has(value.matchId) &&
            value.matchId !== lastCompleted &&
            (value.saved === 'saved' || value.saved === 'local')
          ) {
            lastCompleted = value.matchId;
            confirmed.add(value.matchId);
            completed++;
            completedRooms.add(r);
            if (stopping) return;
            try {
              await command(socket, { type: 'rematch' });
            } catch {
              errors++;
            }
          }
        });
      }
    }
    if (game) await command(crew[0], { type: 'playlist', playlist: [game] });
    await command(crew[0], { type: 'start' });
  }
  const start = Date.now();
  while (Date.now() - start < seconds * 1000) {
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(10000, seconds * 1000 - (Date.now() - start))),
    );
    peakRss = Math.max(peakRss, process.memoryUsage().rss);
    console.log(
      `elapsed ${Math.round((Date.now() - start) / 1000)}s · snapshots ${snapshots} · clients ${clients.filter((c) => c.connected).length}`,
    );
  }
  stopping = true;
  const deadline = Date.now() + 5000;
  while (finished.size > confirmed.size && Date.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, 50));
  for (const last of lastUpdates.values()) {
    const gap = performance.now() - last;
    maxGap = Math.max(gap, maxGap);
    if (gap > 5000) stalls++;
  }
  const verified =
    server && finished.size
      ? checkResults(await readFile(join(process.env.DATA_DIR!, 'matches.ndjson'), 'utf8'))
      : undefined;
  latencies.sort((a, b) => a - b);
  const summary = {
    rooms: roomCount,
    players: clients.length,
    seconds,
    game: game || 'default',
    compactFrames: liveFrames,
    ...(cosmetics && { cosmeticChecks }),
    snapshots,
    completed,
    completedRooms: completedRooms.size,
    finished: finished.size,
    verified,
    stallsOver5s: stalls,
    maxGapMs: Math.round(maxGap),
    playingSamples: gaps.count,
    playingP95Ms: Math.round(gaps.percentile(95) / 1000),
    playingP99Ms: Math.round(gaps.percentile(99) / 1000),
    playingMaxMs: Math.round(gaps.max / 1000),
    serverP95Ms: Math.round(serverGaps.percentile(95) / 1000),
    peakRssMb: Math.round(peakRss / 1048576),
    disconnects,
    errors,
    connected: clients.filter((c) => c.connected).length,
    commandAckP95Ms: Math.round(latencies[Math.floor(latencies.length * 0.95)] || 0),
    eventLoopP95Ms: Math.round(lag.percentile(95) / 1e6),
    rssMb: Math.round(process.memoryUsage().rss / 1048576),
  };
  console.log(JSON.stringify(summary, null, 2));
  if (
    errors ||
    (cosmetics && !cosmeticChecks) ||
    disconnects ||
    stalls ||
    summary.connected !== clients.length ||
    completed !== confirmed.size ||
    finished.size !== confirmed.size ||
    (seconds >= 240 && completedRooms.size !== roomCount)
  )
    process.exitCode = 1;
} finally {
  lag.disable();
  clients.forEach((s) => s.disconnect());
  await server?.close();
}
