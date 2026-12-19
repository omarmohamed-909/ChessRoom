import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { io, type Socket } from 'socket.io-client';
import type { Snapshot } from '@chaos/shared';
import { makeServer } from '../apps/server/src/app';

const live = process.argv.includes('--live');
const short = process.argv.includes('--history-only');
const size = process.argv.includes('--six') ? 6 : process.argv.includes('--four') ? 4 : 2;
const count = process.argv.includes('--parallel') ? 2 : 1;
let url = 'https://chaos-room-omar-909.vercel.app';
let server: Awaited<ReturnType<typeof makeServer>> | undefined;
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
  if (process.argv.includes('--require-mongo'))
    assert.equal(storage, 'mongo', 'Shared storage required');
  const socket = io(url, {
    autoConnect: false,
    forceNew: true,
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
  let failure = '';
  function status() {
    if (failure) throw Error(failure);
    return label + ' ' + (state ? state.game + '/' + state.phase : 'no snapshot');
  }
  socket.on('connect_error', (e) => {
    failure = label + ' ' + e.message;
  });
  socket.on('disconnect', (reason) => {
    if (!planned) failure = label + ' ' + reason;
  });
  socket.on('snapshot', (s: Snapshot) => {
    if (room && s.code !== room) failure = label + ' wrong room';
    if (s.phase === 'playing') games.add(s.game);
    if (label.endsWith('host') && s.phase !== state?.phase)
      log(label, s.round + 1, s.game, s.phase);
    state = s;
  });
  async function connect() {
    planned = false;
    socket.connect();
    await wait(label + ' connect', () => socket.connected, status);
  }
  await connect();
  return {
    id,
    games,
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
      planned = true;
      socket.disconnect();
      socket.auth = { resume: room };
      state = undefined;
      await sleep(5000);
      await connect();
    },
    async history(match: string) {
      try {
        const { recent, stats } = await (await request('/api/history', cookie)).json();
        const expected = state?.players.find((p) => p.id === id);
        const ok =
          expected &&
          stats.matches === 1 &&
          recent.length === 1 &&
          recent[0].matchId === match &&
          recent[0].score === expected.score &&
          stats.points === expected.score &&
          recent[0].players === size;
        if (!ok)
          log(label, 'history mismatch', {
            matches: stats.matches,
            recent: recent.length,
            expectedId: recent[0]?.matchId === match,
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
  if (short) await host.send('playlist', { playlist: ['tiles'] });
  else await sleep(10000);
  for (const p of crew) await p.send('ready', { ready: true });
  await host.send('start');
  const timer = setInterval(() => crew.forEach((p) => p.move()), 100);
  try {
    await waitForCrew('playing', () => crew.every((p) => p.state()?.phase === 'playing'), 25000);
    const match = host.state()!.matchId!;
    assert(match);
    if (!short) {
      await guest.reconnect();
      await waitForCrew(
        'resume',
        () => together() && crew.every((p) => p.state()?.matchId === match),
      );
      log(index, 'rejoined');
      assert.equal(guest.state()!.players.find((p) => p.id === guest.id)?.eligible, true);
    }
    await waitForCrew(
      'finish',
      () =>
        crew.every(
          (p) => p.state()?.phase === 'finished' && ['local', 'saved'].includes(p.state()!.saved),
        ),
      255000,
    );
    assert(together());
    for (const p of crew) {
      assert.equal(p.games.size, short ? 1 : 4);
      assert.equal(p.state()!.history.length, short ? 1 : 4);
      assert.equal(p.state()!.matchId, match);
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
      const results = await Promise.all(crew.map((p) => p.history(match)));
      log(index, 'verified histories', results.filter(Boolean).length, 'of', size);
      if (!results.every(Boolean)) saved = false;
    }
    log(index, 'results agree; history verified:', saved);
    await host.send('rematch');
    await waitForCrew(
      'rematch',
      () =>
        together() &&
        crew.every((p) => p.state()?.phase === 'vote' && p.state()?.matchId !== match) &&
        crew.every((p) => host.state()?.matchId === p.state()?.matchId),
    );
    log(index, 'rematch started');
    for (const p of crew.reverse()) await p.send('leave');
    assert(saved, 'History verification failed');
  } finally {
    clearInterval(timer);
  }
}
try {
  if (!live) {
    server = await makeServer({
      store: { production: false, uri: '', dataDir: await mkdtemp(join(tmpdir(), 'chaos-beta-')) },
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
  await server?.close();
}
