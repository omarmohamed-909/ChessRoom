import { randomUUID } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { io, type Socket } from 'socket.io-client';
import { afterEach, expect, it } from 'vitest';
import { makeServer } from '../apps/server/src/app';
import { beginRound, closeVote, createRoom, finishRound, startMatch, step } from '../apps/server/src/engine';
import {
  CONFIG,
  ARCADE_GAMES,
  CLASSIC_GAMES,
  GAMES,
  DANCES,
  TRAILS,
  danceFor,
  trailFor,
  flairId,
  flairSchema,
  compactFrame,
  expandFrame,
  makePlayer,
  snapshot,
  type Snapshot,
} from '../packages/shared/src/index';

it('keeps the default frame unchanged and adds at most three JSON bytes per custom player', () => {
  const room = createRoom('TESTAB', randomUUID(), 'Guest', 'orbit', 0);
  const state = snapshot(room, 0);
  const base = JSON.stringify(compactFrame(state));
  for (const dance of DANCES) for (const trail of TRAILS) {
    const flair = flairId(dance, trail);
    state.players[0].flair = flair;
    const frame = JSON.stringify(compactFrame(state));
    if (flair === 0) expect(frame).toBe(base);
    expect(frame.length - base.length).toBeLessThanOrEqual(3);
    const unpacked = expandFrame(JSON.parse(frame)).players[0];
    expect(danceFor(unpacked.flair)).toBe(dance);
    expect(trailFor(unpacked.flair)).toBe(trail);
  }
  for (const invalid of [-1, 16, 3.5, '3', null]) expect(flairSchema.safeParse(invalid).success).toBe(false);
});
it.each(GAMES)('round-trips six-player %s frames through the wire with less data', (game) => {
  const now = 1700000000000;
  const room = createRoom('TESTAB', randomUUID(), 'نور', 'sprout', now);
  room.playlist = [game];
  for (let n = 1; n < 6; n++)
    room.players.push(makePlayer(randomUUID(), 'Player ' + n, n, 'classic', now));
  for (const p of room.players) p.ready = true;
  startMatch(room, now);
  closeVote(room, now + 8000);
  beginRound(room, now + 10000);
  Object.assign(room.players[3], { bot: true, botDifficulty: 'hard', rematchRequested: false });
  Object.assign(room.players[2], {
    connected: false,
    disconnectedAt: now + 10300,
    outsideZoneSince: now + 10200,
  });
  Object.assign(room.players[1], {
    flair: 12,
    doorStage: 1,
    feedback: { kind: 'correctDoor', at: now + 10400, value: 1 },
  });
  const state = snapshot(room, now + 10500, room.players[1].id);
  const normal = JSON.stringify(state);
  const packed = JSON.stringify(compactFrame(state));
  expect(expandFrame(JSON.parse(packed))).toStrictEqual(JSON.parse(normal));
  expect(packed.length).toBeLessThan(normal.length * 0.7);
  const size = (s: string) => deflateRawSync(s, { level: 1 }).length;
  expect(size(packed)).toBeLessThan(size(normal));
});

let server: Awaited<ReturnType<typeof makeServer>>;
const clients: Socket[] = [];
let closeServer: (() => Promise<void>) | undefined;
async function openServer() {
  const dataDir = await mkdtemp(join(tmpdir(), 'chaos-net-'));
  server = await makeServer({ store: { uri: '', production: false, dataDir } });
  closeServer = () => server.close();
  await new Promise<void>((resolve) => server.http.listen(0, '127.0.0.1', resolve));
}
afterEach(async () => {
  for (const s of clients.splice(0)) s.disconnect();
  await closeServer?.();
  closeServer = undefined;
});
async function guest(compact = true) {
  const url = 'http://127.0.0.1:' + (server.http.address() as { port: number }).port;
  const session = await fetch(url + '/api/session', { method: 'POST' });
  const cookie = session.headers.getSetCookie()[0].split(';')[0];
  const s = io(url, {
    transports: ['websocket'],
    autoConnect: false,
    reconnection: false,
    extraHeaders: { Cookie: cookie },
    auth: compact ? { compact: 1 } : {},
  });
  clients.push(s);
  await new Promise<void>((resolve, reject) =>
    s.once('connect', resolve).once('connect_error', reject).connect(),
  );
  return s;
}
async function send(s: Socket, type: string, other: Record<string, unknown> = {}) {
  return s.timeout(3000).emitWithAck('command', { id: randomUUID(), type, ...other });
}
const profile = { name: 'Tester', skin: 'classic' };

it('accepts all practice cards, then still allows a multiplayer room while limiting repeats', async () => {
  await openServer();
  const s = await guest();
  for (const practiceGame of GAMES) {
    const c = await send(s, 'create', { ...profile, training: true, practiceGame });
    expect(c.ok).toBe(true);
    expect((await send(s, 'start')).ok).toBe(true);
    expect(server.rooms.get(c.code)?.game).toBe(practiceGame);
    expect((await send(s, 'leave')).ok).toBe(true);
  }
  expect((await send(s, 'create', { ...profile, training: true })).error).toBe('RATE_LIMITED');
  expect((await send(s, 'create', profile)).ok).toBe(true);
});

it('broadcasts the same five arcade boards to six compact clients in a Friends Cup', async () => {
  await openServer();
  const peers = await Promise.all(Array.from({ length: 6 }, () => guest()));
  const [host, ...others] = peers;
  const { code } = await send(host, 'create', profile);
  for (const [i, peer] of others.entries())
    expect((await send(peer, 'join', { ...profile, name: 'Seat ' + i, code })).ok).toBe(true);
  expect((await send(host, 'playlist', { playlist: ARCADE_GAMES })).ok).toBe(true);
  expect((await send(host, 'tournament', { total: 2 })).ok).toBe(true);
  for (const peer of peers) await send(peer, 'ready', { ready: true });
  expect((await send(host, 'start')).ok).toBe(true);
  const room = server.rooms.get(code)!;
  for (const [index, game] of ARCADE_GAMES.entries()) {
    const received = peers.map(peer => new Promise<Snapshot>(resolve => {
      const listen = (f: ReturnType<typeof compactFrame>) => {
        if (f.phase !== 'playing' || f.game !== game) return;
        peer.off('frame', listen);
        resolve(expandFrame(f));
      };
      peer.on('frame', listen);
    }));
    closeVote(room, Date.now());
    beginRound(room, Date.now());
    const frames = await Promise.all(received);
    expect(frames[0]).toMatchObject({ game, round: index, leg: [1, 2], phase: 'playing' });
    expect(frames[0].players).toHaveLength(6);
    for (const f of frames.slice(1)) expect(f).toEqual(frames[0]);
    finishRound(room, Date.now());
    step(room, room.endsAt, 0);
  }
  expect(room.history.map(r => r.game)).toEqual(ARCADE_GAMES);
  expect(room.tournament?.completed).toBe(1);
}, 12000);

it('keeps two guests synchronized with four classic bots, including private door clues', async () => {
  await openServer();
  const peers = await Promise.all([guest(), guest()]);
  const [host, friend] = peers;
  const { code } = await send(host, 'create', profile);
  expect((await send(friend, 'join', { ...profile, code, name: 'Friend' })).ok).toBe(true);
  for (const difficulty of ['easy', 'medium', 'hard', 'easy']) {
    expect((await send(host, 'addBot', { lang: 'en', difficulty })).ok).toBe(true);
  }
  expect((await send(host, 'playlist', { playlist: CLASSIC_GAMES })).ok).toBe(true);
  for (const peer of peers) await send(peer, 'ready', { ready: true });
  expect((await send(host, 'start')).ok).toBe(true);
  const room = server.rooms.get(code)!;
  for (const game of CLASSIC_GAMES) {
    const frames = peers.map(peer => new Promise<Snapshot>(resolve => {
      const listen = (frame: ReturnType<typeof compactFrame>) => {
        if (frame.phase !== 'playing' || frame.game !== game) return;
        peer.off('frame', listen);
        resolve(expandFrame(frame));
      };
      peer.on('frame', listen);
    }));
    const now = Date.now();
    closeVote(room, now - 3200);
    room.vote!.selected = 0;
    beginRound(room, now - 2000);
    if (game === 'doors') room.players[1].doorStage = 1;
    const previous = room.players.map(p => p.lastSeq);
    step(room, now, 1 / CONFIG.tickRate);
    const [a, b] = await Promise.all(frames);
    expect(a.players).toEqual(b.players);
    expect(a.players.filter(p => p.bot)).toHaveLength(4);
    expect(a.players.some((p, i) => p.bot && p.lastSeq > previous[i])).toBe(true);
    if (game === 'doors') {
      expect(a.doors[0].clue).not.toBeNull();
      expect(b.doors[0].clue).toBeNull();
      expect(b.doors[1].clue).not.toBeNull();
    }
    finishRound(room, Date.now());
    step(room, room.endsAt, 0);
  }
  expect(room.history.map(r => r.game)).toEqual(CLASSIC_GAMES);
}, 12000);

it('releases capacity after the last human reservation expires even with bots', async () => {
  await openServer();
  const [host, peer, next] = await Promise.all([guest(), guest(), guest()]);
  const { code } = await send(host, 'create', profile);
  await send(peer, 'join', { ...profile, code });
  expect((await send(host, 'addBot', { lang: 'en' })).ok).toBe(true);
  const room = server.rooms.get(code)!;
  host.disconnect();
  peer.disconnect();
  await expect.poll(() => room.players.filter((p) => !p.connected).length).toBe(2);
  const old = process.env.MAX_ROOMS;
  try {
    process.env.MAX_ROOMS = '1';
    room.players[0].disconnectedAt = Date.now() - CONFIG.reconnectMs;
    expect((await send(next, 'quickMatch', profile)).error).toBe('SERVER_FULL');
    expect(server.rooms.has(code)).toBe(true);
    room.players[1].disconnectedAt = Date.now() - CONFIG.reconnectMs;
    await expect.poll(() => server.rooms.size).toBe(0);
    expect((await send(next, 'quickMatch', profile)).ok).toBe(true);
  } finally {
    if (old === undefined) delete process.env.MAX_ROOMS;
    else process.env.MAX_ROOMS = old;
  }
});

it('keeps legacy snapshots for mixed clients and sends only each viewer’s own door clues', async () => {
  await openServer();
  const [host, legacy] = await Promise.all([guest(), guest(false)]);
  const { code } = await send(host, 'create', profile);
  await send(legacy, 'join', { ...profile, code });
  await send(host, 'playlist', { playlist: ['doors'] });
  for (const s of [host, legacy]) await send(s, 'ready', { ready: true });
  await send(host, 'start');
  const room = server.rooms.get(code)!;
  const lobby = new Promise<Snapshot>((resolve) => legacy.once('snapshot', resolve));
  expect((await lobby).phase).toBe('vote');
  closeVote(room, Date.now());
  beginRound(room, Date.now());
  room.players[1].doorStage = 1;
  const [mine, theirs] = await Promise.all([
    new Promise<Snapshot>((resolve) => host.once('frame', (f) => resolve(expandFrame(f)))),
    new Promise<Snapshot>((resolve) => legacy.once('snapshot', resolve)),
  ]);
  expect(mine.doors.map((d) => d.clue)).toEqual([room.doors[0].target, null, null]);
  expect(theirs.doors.map((d) => d.clue)).toEqual([null, room.doors[1].target, null]);
});

it('keeps six independent guests in sync through a disconnect, resume and fresh input', async () => {
  await openServer();
  const peers = await Promise.all(Array.from({ length: 6 }, () => guest()));
  const [host, ...others] = peers;
  const { code } = await send(host, 'quickMatch', profile);
  for (const [i, s] of others.entries()) {
    expect(await send(s, 'quickMatch', { ...profile, name: 'Guest ' + i })).toMatchObject({
      ok: true,
      code,
    });
  }
  await send(host, 'playlist', { playlist: ['push'] });
  for (const s of peers) await send(s, 'ready', { ready: true });
  expect((await send(host, 'start')).ok).toBe(true);
  const room = server.rooms.get(code)!;
  const { matchId, round } = room;
  closeVote(room, Date.now());
  beginRound(room, Date.now());
  const states: (Snapshot | undefined)[] = [];
  const counts = peers.map(() => 0);
  peers.forEach((s, i) => {
    s.on('frame', (f) => {
      states[i] = expandFrame(f);
      counts[i]++;
    });
    s.emit('input', { x: 0, y: 0.15, seq: 1, matchId, round });
  });
  await expect.poll(() => Math.min(...counts)).toBeGreaterThanOrEqual(5);
  const ids = room.players.map((p) => p.id);
  for (const state of states) {
    expect(state).toMatchObject({ phase: 'playing', game: 'push', matchId });
    expect(state!.players.map((p) => p.id)).toEqual(ids);
    expect(state!.players.every((p) => p.lastSeq === 1)).toBe(true);
  }
  const lost = peers[4];
  lost.disconnect();
  await expect.poll(() => states[0]?.players[4].connected).toBe(false);
  expect(states[0]?.players[4].reconnectTimer?.remainingMs).toBeGreaterThan(0);
  const fresh = new Promise<Snapshot>((resolve) => lost.once('snapshot', resolve));
  lost.auth = { resume: code, compact: 1 };
  lost.connect();
  const restored = await fresh;
  expect(restored.players[4]).toMatchObject({
    id: ids[4],
    connected: true,
    eligible: true,
    lastSeq: -1,
  });
  expect(restored.matchId).toBe(matchId);
  expect(restored.players).toHaveLength(6);
  lost.emit('input', { x: 0, y: -1, seq: 2, matchId, round });
  await expect.poll(() => states.every((state) => state?.players[4].lastSeq === 2)).toBe(true);
  const results = peers.map(
    (s) =>
      new Promise<Snapshot>((resolve) => {
        s.on('snapshot', (state: Snapshot) => {
          if (state.phase === 'finished') resolve(state);
        });
      }),
  );
  room.endsAt = Date.now();
  await expect.poll(() => room.phase).toBe('roundResults');
  room.endsAt = Date.now();
  const scores = (await Promise.all(results)).map((s) => s.finalists?.map((p) => [p.id, p.score]));
  expect(scores[0]).toHaveLength(6);
  expect(scores.every((s) => JSON.stringify(s) === JSON.stringify(scores[0]))).toBe(true);
});
