import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { io, type Socket } from 'socket.io-client';
import { CONFIG, type Snapshot } from '@chaos/shared';
import { makeServer } from '../apps/server/src/app';

const live = process.argv.includes('--live');
const short = process.argv.includes('--history-only');
const fullRematch = process.argv.includes('--full-rematch');
const requireMongo = process.argv.includes('--require-mongo');
assert(!(short && fullRematch), 'Choose a short history check or two complete matches');
const size = process.argv.includes('--six') ? 6 : process.argv.includes('--four') ? 4 : 2;
const count = process.argv.includes('--parallel') ? 2 : 1;
let url = 'https://chaos-room-omar-909.vercel.app';
let server: Awaited<ReturnType<typeof makeServer>> | undefined;
let mongo: { uri: string; stop(): Promise<void> } | undefined;
const sockets: Socket[] = [];
const start = Date.now();
const log = (...args: unknown[]) =>
  console.log(Math.round((Date.now() - start) / 1000) + 's', ...args);
async function wait(label: string, check: () => boolean, status: () => string, ms = 12000) {
  const end = Date.now() + ms;
  while (true) {
    const current = status();
    if (check()) return;
    if (Date.now() > end) throw Error('Timed out: ' + label + ' | ' + current);
    await sleep(100);
  }
}
async function request(path: string, cookie = '') {
  const response = await fetch(url + path, {
    method: path === '/api/session' ? 'POST' : 'GET',
    redirect: 'error',
    headers: cookie ? { Cookie: cookie } : {},
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error(path + ' HTTP ' + response.status);
  return response;
}
async function player(label: string) {
  const response = await request('/api/session');
  const cookie = response.headers.getSetCookie()[0]?.split(';')[0];
  assert(cookie, 'missing guest cookie');
  const { id, storage, googleEnabled } = await response.json();
  log(label, 'session', storage, { googleEnabled });
  if (requireMongo) assert.equal(storage, 'mongo', 'Shared storage required');
  const socket = io(url, {
    autoConnect: false,
    forceNew: true,
    auth: { smokeTest: true },
    reconnection: false,
    transports: ['websocket'],
    ...(live ? { path: '/api/game', addTrailingSlash: false } : {}),
    extraHeaders: { Cookie: cookie, Origin: live ? url : 'http://localhost:3000' },
  });
  sockets.push(socket);
  let state: Snapshot | undefined,
    planned = false,
    seq = 0,
    room = '';
  const games = new Set<string>();
  const scores = new Map<string, number>();
  let lastFrame = 0;
  let maxGap = 0;
  const playingGaps: number[] = [];
  let maxServerGap = 0;
  let failure = '';
  let missed = false;
  function status() {
    const phase = state ? state.game + '/' + state.phase : 'no snapshot';
    const detail = phase + (lastFrame ? ' frame age ' + (Date.now() - lastFrame) + 'ms' : '');
    if (failure) throw Error(failure + ' ' + detail);
    return label + ' ' + detail;
  }
  socket.on('testInstance', (tag: string) => log(label, 'instance', tag));
  socket.on('connect_error', (e: Error & { data?: { testInstance?: string } }) => {
    if (live && room && e.message === 'RESUME_MISSED') {
      missed = true;
      log(label, 'RESUME_MISSED', e.data?.testInstance);
      return;
    }
    failure = label + ' ' + e.message;
  });
  socket.on('disconnect', (reason) => {
    if (!planned) failure = label + ' ' + reason;
  });
  socket.on('snapshot', (s: Snapshot) => {
    const now = Date.now();
    if (lastFrame) {
      const gap = now - lastFrame;
      maxGap = Math.max(maxGap, gap);
      if (state && state.phase === 'playing' && s.phase === 'playing' &&
          s.matchId === state.matchId && s.round === state.round) {
        playingGaps.push(gap);
        maxServerGap = Math.max(maxServerGap, s.serverTime - state.serverTime);
      }
      // The web client reconnects after five seconds without a room snapshot.
      if (gap > 5000) {
        log(label, 'stale snapshots', gap, 'ms, server delta', state && s.serverTime - state.serverTime,
          'ms', state?.game, state?.phase, '->', s.game, s.phase);
      }
    }
    lastFrame = now;
    if (state && s.matchId !== state.matchId) games.clear();
    if (room && s.code !== room) failure = label + ' wrong room';
    if (s.phase === 'playing') games.add(s.game);
    if (label.endsWith('host') && s.phase !== state?.phase)
      log(label, s.round + 1, s.game, s.phase);
    state = s;
  });
  async function connect(deadline = Date.now() + 12000) {
    planned = false;
    do {
      missed = false;
      socket.connect();
      await wait(label + ' connect', () => socket.connected || missed, status, deadline - Date.now());
      if (socket.connected) return;
      // Match the browser's room lookup retries, without extending the reserved seat.
      await sleep(1000 + Math.random() * 700);
    } while (Date.now() < deadline);
    throw Error(status() + ' resume window exhausted');
  }
  await connect();
  return {
    id,
    games,
    maxGap: () => maxGap,
    movementGaps() {
      playingGaps.sort((a, b) => a - b);
      return {
        p95Ms: playingGaps[Math.floor(playingGaps.length * 0.95)],
        maxMs: playingGaps.at(-1),
        maxServerDeltaMs: maxServerGap,
      };
    },
    status,
    state: () => state,
    bind(code: string) {
      room = code;
    },
    async send(type: string, fields: Record<string, unknown> = {}) {
      const result = await socket
        .timeout(8000)
        .emitWithAck('command', { type, id: randomUUID(), ...fields })
        .catch((cause: unknown) => {
          throw new Error(type + ' failed: ' + status(), { cause });
        });
      if (!result.ok) throw Error(label + ' ' + type + ' ' + result.error);
      return result.code as string;
    },
    move() {
      if (!socket.connected || !state || !['vote', 'playing'].includes(state.phase)) return;
      const t = Date.now() / 1300;
      socket.volatile.emit('input', {
        seq: ++seq,
        x: Math.sin(t),
        y: Math.cos(t),
        round: state.round,
        matchId: state.matchId,
      });
    },
    async reconnect() {
      const deadline = Date.now() + CONFIG.reconnectMs;
      planned = true;
      socket.disconnect();
      socket.auth = { smokeTest: true, resume: room };
      state = undefined;
      lastFrame = 0;
      await sleep(5000);
      await connect(deadline);
    },
    record(match: string) {
      const seat = state?.players.find((p) => p.id === id);
      assert(seat?.eligible && seat.playing, label + ' lost its seat');
      assert(!scores.has(match), 'Reused match ID');
      scores.set(match, seat.score);
    },
    async history() {
      try {
        const { recent, stats } = await (await request('/api/history', cookie)).json();
        const ok =
          stats.matches === scores.size &&
          recent.length === scores.size &&
          stats.points === [...scores.values()].reduce((sum, x) => sum + x, 0) &&
          [...scores].every(([match, score]) =>
            recent.some((r: { matchId: string; score: number; players: number }) =>
              r.matchId === match && r.score === score && r.players === size));
        if (!ok)
          log(label, 'history mismatch', {
            matches: stats.matches,
            recent: recent.length,
            expectedMatches: scores.size,
          });
        return ok;
      } catch (err) {
        log(label, 'history request failed', err instanceof Error ? err.message : 'unknown');
        return false;
      }
    },
  };
}
async function run(index: number) {
  const host = await player(index + ' host');
  const code = await host.send('create', { name: 'Beta Host', skin: 'classic', training: false });
  host.bind(code);
  const guest = await player(index + ' guest');
  assert.notEqual(host.id, guest.id);
  guest.bind(code);
  await guest.send('join', { code, name: 'Beta Guest', skin: 'sprout' });
  const crew = [host, guest];
  while (crew.length < size) {
    const next = await player(index + ' guest' + crew.length);
    next.bind(code);
    await next.send('join', { code, name: 'Guest ' + crew.length, skin: 'classic' });
    crew.push(next);
  }
  assert.equal(new Set(crew.map((p) => p.id)).size, size);
  const together = () =>
    crew.every((p) => {
      const s = p.state();
      return (
        s?.code === code &&
        s.players.length === size &&
        crew.every((q) => s.players.some((x) => x.id === q.id && x.connected))
      );
    });
  const describe = () => crew.map((p) => p.status()).join(', ');
  const waitForCrew = (phase: string, check: () => boolean, ms?: number) =>
    wait(index + ' ' + phase, check, describe, ms);
  await waitForCrew('lobby', together);
  assert(crew.every(p => p.state()?.smokeTest), 'Deploy unranked test rooms before running matches');
  if (short) await host.send('playlist', { playlist: ['tiles'] });
  else await sleep(10000);
  for (const p of crew) await p.send('ready', { ready: true });
  await host.send('start');
  const timer = setInterval(() => crew.forEach((p) => p.move()), 100);
  async function play(rejoining: typeof host) {
    await waitForCrew('playing', () => crew.every((p) => p.state()?.phase === 'playing'), 25000);
    const match = host.state()!.matchId!;
    assert(match);
    if (!short) {
      await rejoining.reconnect();
      await waitForCrew(
        'resume',
        () => together() && crew.every((p) => p.state()?.matchId === match),
      );
      log(index, rejoining === host ? 'host rejoined' : 'guest rejoined');
      assert.equal(rejoining.state()!.players.find((p) => p.id === rejoining.id)?.eligible, true);
      assert.equal(host.state()!.hostId, host.id);
    }
    await waitForCrew(
      'finish',
      () =>
        crew.every(
          (p) => p.state()?.phase === 'finished' &&
            (p.state()!.saved === 'saved' || (!requireMongo && p.state()!.saved === 'local')),
        ),
      255000,
    );
    assert(together());
    for (const p of crew) {
      assert.equal(p.games.size, short ? 1 : 4);
      assert.equal(p.state()!.history.length, short ? 1 : 4);
      assert.equal(p.state()!.matchId, match);
      p.record(match);
    }
    for (const member of crew) {
      assert.deepEqual(host.state()!.history, member.state()!.history);
      assert.deepEqual(
        host.state()!.players.map((p) => p.score),
        member.state()!.players.map((p) => p.score),
      );
    }
    let saved = true;
    for (let attempt = 0; attempt < (short ? 3 : 1); attempt++) {
      if (attempt) await sleep(1500);
      const results = await Promise.all(crew.map((p) => p.history()));
      log(index, 'verified histories', results.filter(Boolean).length, 'of', size);
      if (!results.every(Boolean)) saved = false;
    }
    log(index, 'results agree; history verified:', saved);
    assert(saved, 'History verification failed');
    return match;
  }
  try {
    const match = await play(guest);
    await host.send('rematch');
    await waitForCrew(
      'rematch',
      () =>
        together() &&
        crew.every((p) => p.state()?.phase === 'vote' && p.state()?.matchId !== match) &&
        crew.every((p) => host.state()?.matchId === p.state()?.matchId),
    );
    log(index, 'rematch started');
    if (fullRematch) {
      await play(host);
      log(index, 'two matches completed');
    }
    const gaps = crew.map((p) => p.maxGap());
    log(index, 'largest unplanned snapshot gaps (ms)', gaps);
    log(index, 'in-play delivery gaps', crew.map((p) => p.movementGaps()));
    for (const p of crew.reverse()) await p.send('leave');
    assert(gaps.every((gap) => gap <= 5000), 'Snapshot gap exceeded the browser recovery threshold');
  } finally {
    clearInterval(timer);
  }
}
try {
  if (!live) {
    if (requireMongo) {
      const { mongoFixture } = await import('../tests/helpers/mongo');
      mongo = await mongoFixture();
    }
    server = await makeServer({
      store: { production: false, uri: mongo?.uri ?? '', dataDir: await mkdtemp(join(tmpdir(), 'chaos-beta-')) },
    });
    await new Promise<void>((resolve) => server!.http.listen(0, '127.0.0.1', resolve));
    url = 'http://127.0.0.1:' + (server.http.address() as { port: number }).port;
  }
  log(url, count, 'room(s)');
  for (const path of ['/health', '/ready'])
    assert.equal((await (await request(path)).json()).ok, true);
  const runs = await Promise.allSettled(Array.from({ length: count }, (_, i) => run(i + 1)));
  for (const r of runs)
    if (r.status === 'rejected') {
      console.error(r.reason);
      process.exitCode = 1;
    }
  if (!process.exitCode) log('PASS');
} finally {
  sockets.forEach((s) => s.disconnect());
  try {
    await server?.close();
  } finally {
    await mongo?.stop();
  }
}
