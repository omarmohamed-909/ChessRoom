import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { makeServer } from '../apps/server/src/app';
import { closeVote, beginRound, finishRound } from '../apps/server/src/engine';
import { COLORS, CONFIG, snapshot, type Snapshot } from '../packages/shared/src/index';
import { resultCardSvg } from '../apps/web/src/lib/resultCard';
let server: Awaited<ReturnType<typeof makeServer>>, url: string;
const clients: Socket[] = [];
async function guest(smokeTest = false) {
  const response = await fetch(`${url}/api/session`, { method: 'POST' }),
    cookie = response.headers.getSetCookie()[0].split(';')[0],
    identity = (await response.json()) as { id: string };
  const socket = io(url, {
    auth: { smokeTest },
    extraHeaders: { Cookie: cookie },
    transports: ['websocket'],
    autoConnect: false,
  });
  clients.push(socket);
  await new Promise<void>((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', reject);
    socket.connect();
  });
  return { socket, cookie, id: identity.id };
}
async function command(socket: Socket, data: Record<string, unknown>) {
  return (await socket.timeout(3000).emitWithAck('command', { id: randomUUID(), ...data })) as {
    ok: boolean;
    code?: string;
    error?: string;
  };
}
beforeAll(async () => {
  process.env.DATA_DIR = await mkdtemp(join(tmpdir(), 'chaos-test-'));
  process.env.ADMIN_TOKEN = 'test-admin-only';
  server = await makeServer({
    store: { uri: '', dataDir: process.env.DATA_DIR, production: false },
  });
  await new Promise<void>((resolve) => server.http.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(server.http.address() as { port: number }).port}`;
});
afterAll(async () => {
  clients.forEach((c) => c.disconnect());
  await server?.close();
});
describe('real Socket.IO sessions', () => {
  it('requires a signed guest cookie', async () => {
    const socket = io(url, { transports: ['websocket'], reconnection: false, autoConnect: false });
    clients.push(socket);
    const error = await new Promise<Error>((resolve) => {
      socket.once('connect_error', resolve);
      socket.connect();
    });
    expect(error.message).toBe('SESSION_REQUIRED');
  });
  it('creates and joins rooms; enforces host and readiness; deduplicates commands; reconnects', async () => {
    const host = await guest(),
      guest2 = await guest();
    const created = await command(host.socket, {
      type: 'create',
      name: 'عمر',
      skin: 'sprout',
      training: false,
    });
    expect(created.ok).toBe(true);
    const code = created.code!;
    expect(
      (await command(guest2.socket, { type: 'join', code, name: 'نور', skin: 'crown' })).ok,
    ).toBe(true);
    expect((await command(guest2.socket, { type: 'start' })).error).toBe('HOST_ONLY');
    expect((await command(host.socket, { type: 'start' })).error).toBe('NOT_READY');
    await command(host.socket, { type: 'ready', ready: true });
    await command(guest2.socket, { type: 'ready', ready: true });
    const start = { type: 'start', id: randomUUID() };
    expect((await command(host.socket, start)).ok).toBe(true);
    const room = server.rooms.get(code)!,
      matchId = room.matchId;
    expect((await command(host.socket, start)).ok).toBe(true);
    expect(room.matchId).toBe(matchId);
    const p = room.players.find((p) => p.id === host.id)!;
    host.socket.emit('input', { x: 1, y: 0, seq: 1, matchId, round: 0 });
    await new Promise((r) => setTimeout(r, 80));
    expect(p.x).toBeGreaterThan(6);
    const first = { type: 'dash', id: randomUUID(), matchId, round: 0, phase: 'vote' };
    expect((await command(host.socket, first)).ok).toBe(true);
    const ready = p.dashReadyAt;
    expect((await command(host.socket, first)).ok).toBe(true);
    expect(p.dashReadyAt).toBe(ready);
    expect(
      (await command(host.socket, { type: 'dash', matchId: randomUUID(), round: 0, phase: 'vote' }))
        .error,
    ).toBe('STALE_COMMAND');
    host.socket.emit('input', { x: 10000, y: 0, seq: 2, matchId, round: 0 });
    await new Promise((r) => setTimeout(r, 50));
    expect(p.input.x).toBe(1);
    expect((await command(host.socket, { type: 'appearance', skin: 'ninja' })).ok).toBe(true);
    expect(p.skin).toBe('ninja');
    for (const skin of ['classic', 'sprout', 'crown', 'headphones', 'bunny']) {
      expect((await command(host.socket, { type: 'appearance', skin })).ok).toBe(true);
      expect(p.skin).toBe(skin);
    }
    guest2.socket.disconnect();
    const seats = room.players.map(({ id, color }) => ({ id, color }));
    await new Promise((r) => setTimeout(r, 50));
    expect(room.players.find((p) => p.id === guest2.id)?.connected).toBe(false);
    guest2.socket.auth = { resume: 'WRONG2' };
    const missed = new Promise<Error>((resolve) => guest2.socket.once('connect_error', resolve));
    guest2.socket.connect();
    expect((await missed).message).toBe('RESUME_MISSED');
    expect(room.players.find((p) => p.id === guest2.id)?.connected).toBe(false);
    guest2.socket.auth = { resume: code };
    const restored = new Promise<Snapshot>((resolve) => guest2.socket.once('snapshot', resolve));
    guest2.socket.connect();
    const state = await restored;
    expect(state.code).toBe(code);
    expect(state.matchId).toBe(matchId);
    expect(state.players.map(({ id, color }) => ({ id, color }))).toEqual(seats);
    expect(state.players.find((p) => p.id === guest2.id)?.connected).toBe(true);
    expect(state).not.toHaveProperty('seed');
  });
  it('rejects unauthenticated admin requests', async () => {
    const response = await fetch(`${url}/api/admin`);
    expect(response.status).toBe(403);
    const admin = await fetch(`${url}/api/admin`, {
      headers: { Authorization: 'Bearer test-admin-only' },
    });
    expect(admin.status).toBe(200);
    expect((await admin.json()).metrics.started).toBe(1);
  });
  it('persists a result only once', async () => {
    const room = [...server.rooms.values()][0],
      state = { ...room, protocol: 1, serverTime: Date.now() } as unknown as Snapshot;
    await server.store.save(state);
    await server.store.save(state);
    const { readFile } = await import('node:fs/promises');
    const content = await readFile(join(process.env.DATA_DIR!, 'matches.ndjson'), 'utf8');
    expect(content.trim().split('\n')).toHaveLength(1);
    expect((await fetch(`${url}/api/history`)).status).toBe(401);
    const fresh = await guest();
    const emptyRes = await fetch(`${url}/api/history`, {
      headers: { Cookie: fresh.cookie },
    });
    expect(emptyRes.status).toBe(200);
    expect((await emptyRes.json()).stats.matches).toBe(0);
  });
  it('lets a guest leave an active match and create another room', async () => {
    const p = await guest();
    const first = await command(p.socket, {
      type: 'create',
      name: 'Test',
      skin: 'classic',
      training: true,
      practiceGame: 'doors',
    });
    expect((await command(p.socket, { type: 'start' })).ok).toBe(true);
    expect(server.rooms.get(first.code!)).toMatchObject({ game: 'doors', playlist: ['doors'] });
    expect((await command(p.socket, { type: 'leave' })).ok).toBe(true);
    expect(server.rooms.has(first.code!)).toBe(false);
    const second = await command(p.socket, {
      type: 'create',
      name: 'Test',
      skin: 'sprout',
      training: false,
      practiceGame: 'doors',
    });
    expect(second.ok).toBe(true);
    expect(server.rooms.get(second.code!)?.playlist).toHaveLength(4);
    expect(second.code).not.toBe(first.code);
    expect((await command(p.socket, { type: 'leave' })).ok).toBe(true);
    expect(server.rooms.has(second.code!)).toBe(false);
  });
  it('reclaims abandoned practice after the reconnect window and frees the guest membership', async () => {
    const { socket } = await guest();
    const create = { type: 'create', name: 'Test', skin: 'classic', training: true };
    const first = await command(socket, create);
    expect((await command(socket, { type: 'start' })).ok).toBe(true);
    const room = server.rooms.get(first.code!)!;
    const player = room.players[0];
    socket.disconnect();
    await expect.poll(() => player.connected).toBe(false);
    expect(server.rooms.has(room.code)).toBe(true);

    // Advance only this room's idle clock, keeping real network timers running.
    room.updatedAt = player.disconnectedAt = Date.now() - CONFIG.reconnectMs - 1;
    await expect.poll(() => server.rooms.has(room.code)).toBe(false);
    await new Promise<void>((resolve) => socket.once('connect', resolve).connect());
    expect((await command(socket, create)).ok).toBe(true);
    expect((await command(socket, { type: 'leave' })).ok).toBe(true);
  });
  it.each(['join', 'addBot'])('detaches expired lobby seats on %s before a stale resume', async (type) => {
    const [host, peer, other] = await Promise.all([guest(), guest(), guest()]);
    const profile = { name: 'Player', skin: 'classic' };
    const { code } = await command(host.socket, { type: 'create', ...profile });
    await command(peer.socket, { type: 'join', code, ...profile });
    const room = server.rooms.get(code!)!;
    const seat = room.players.find((p) => p.id === peer.id)!;
    const waiting = new Promise<Snapshot>((resolve) => {
      const listen = (s: Snapshot) => {
        if (!s.players.some((p) => p.id === peer.id && !p.connected)) return;
        host.socket.off('snapshot', listen);
        resolve(s);
      };
      host.socket.on('snapshot', listen);
    });
    peer.socket.disconnect();
    const away = (await waiting).players.find((p) => p.id === peer.id)!;
    expect(away.reconnectTimer?.remainingMs).toBeGreaterThan(0);
    expect(away.reconnectTimer?.remainingMs).toBeLessThanOrEqual(CONFIG.reconnectMs);
    expect(away).not.toHaveProperty('disconnectedAt');
    seat.disconnectedAt = Date.now() - CONFIG.reconnectMs;
    const ack = type === 'join'
      ? await command(other.socket, { type, code, ...profile })
      : await command(host.socket, { type, lang: 'en' });
    expect(ack.ok).toBe(true);
    expect(room.players).not.toContain(seat);
    peer.socket.auth = { resume: code };
    const missed = new Promise<Error>((resolve) => peer.socket.once('connect_error', resolve));
    peer.socket.connect();
    expect((await missed).message).toBe('RESUME_MISSED');
    peer.socket.auth = {};
    await new Promise<void>((resolve) => peer.socket.once('connect', resolve).connect());
    expect((await command(peer.socket, { type: 'create', ...profile })).ok).toBe(true);
    for (const client of [peer, other, host]) await command(client.socket, { type: 'leave' });
  });
  it('resyncs just the requesting player and limits repeated requests', async () => {
    const user = await guest();
    const { code } = await command(user.socket, { type: 'create', name: 'Ada', skin: 'classic' });
    const count = async () => {
      const response = await fetch(url + '/api/admin', {
        headers: { Authorization: 'Bearer test-admin-only' },
      });
      return (await response.json()).metrics.resyncs;
    };
    const before = await count();
    const frame = new Promise<Snapshot>((resolve) => user.socket.once('snapshot', resolve));
    user.socket.emit('resync');
    user.socket.emit('resync');
    expect((await frame).code).toBe(code);
    await command(user.socket, { type: 'leave' });
    expect(await count()).toBe(before + 1);
  });
  it('caps rooms at six and makes mid-match newcomers wait for the next match', async () => {
    const room = [...server.rooms.values()][0];
    for (let i = 0; i < 4; i++) {
      const p = await guest();
      expect(
        (
          await command(p.socket, {
            type: 'join',
            code: room.code,
            name: `Guest ${i}`,
            skin: 'classic',
          })
        ).ok,
      ).toBe(true);
      expect(room.players.find((x) => x.id === p.id)?.playing).toBe(false);
    }
    expect(new Set(room.players.map((p) => COLORS[p.color]))).toEqual(new Set(COLORS));
    const extra = await guest();
    expect(
      (
        await command(extra.socket, {
          type: 'join',
          code: room.code,
          name: 'Extra',
          skin: 'classic',
        })
      ).error,
    ).toBe('ROOM_FULL');
  });
  it('cannot kick a player from a different room, and an offline kick leaves no stale membership', async () => {
    const host = await guest(),
      outsider = await guest(),
      offline = await guest();
    const a = await command(host.socket, {
      type: 'create',
      name: 'Host',
      skin: 'classic',
      training: false,
    });
    const b = await command(outsider.socket, {
      type: 'create',
      name: 'Outside',
      skin: 'classic',
      training: false,
    });
    expect((await command(host.socket, { type: 'kick', playerId: outsider.id })).error).toBe(
      'PLAYER_NOT_FOUND',
    );
    expect(server.rooms.get(b.code!)!.players[0].connected).toBe(true);
    await command(offline.socket, { type: 'join', code: a.code, name: 'Offline', skin: 'classic' });
    offline.socket.disconnect();
    await expect
      .poll(() => server.rooms.get(a.code!)!.players.find((p) => p.id === offline.id)?.connected)
      .toBe(false);
    expect((await command(host.socket, { type: 'kick', playerId: offline.id })).ok).toBe(true);
    await new Promise<void>((resolve, reject) => {
      offline.socket.once('connect', () => resolve());
      offline.socket.once('connect_error', reject);
      offline.socket.connect();
    });
    expect(
      (
        await command(offline.socket, {
          type: 'create',
          name: 'Back',
          skin: 'sprout',
          training: false,
        })
      ).ok,
    ).toBe(true);
  });
  it('lets only the host add and remove bots in the lobby and start a match with bots', async () => {
    const host = await guest(),
      other = await guest();
    const created = await command(host.socket, {
      type: 'create',
      name: 'Host',
      skin: 'sprout',
      training: false,
    });
    const code = created.code!;
    await command(other.socket, { type: 'join', code, name: 'Guest', skin: 'classic' });
    expect((await command(other.socket, { type: 'addBot', lang: 'ar' })).error).toBe('HOST_ONLY');
    expect((await command(host.socket, { type: 'addBot', lang: 'ar' })).ok).toBe(true);
    const room = server.rooms.get(code)!;
    const bot = room.players.find((p) => p.bot)!;
    expect(bot).toBeDefined();
    expect(bot.botDifficulty).toBe('easy');
    const change = { type: 'setBotDifficulty', playerId: bot.id, difficulty: 'medium' };
    expect((await command(other.socket, change)).error).toBe('HOST_ONLY');
    expect((await command(host.socket, { ...change, playerId: room.hostId })).error).toBe('PLAYER_NOT_FOUND');
    expect((await command(host.socket, { ...change, difficulty: 'unfair' })).error).toBe('INVALID_COMMAND');
    expect((await command(host.socket, change)).ok).toBe(true);
    expect(bot.botDifficulty).toBe('medium');
    expect((await command(host.socket, { type: 'kick', playerId: bot.id })).ok).toBe(true);
    expect(room.players.some((p) => p.bot)).toBe(false);
    expect((await command(other.socket, { type: 'leave' })).ok).toBe(true);
    expect(server.rooms.has(code)).toBe(true);
    expect((await command(host.socket, { type: 'addBot', lang: 'en', difficulty: 'hard' })).ok).toBe(true);
    const hardBot = room.players.find((p) => p.bot)!;
    expect(hardBot.botDifficulty).toBe('hard');
    expect(
      (await command(host.socket, { type: 'playlist', playlist: [] })).error,
    ).toBe('INVALID_COMMAND');
    expect(
      (await command(host.socket, { type: 'playlist', playlist: ['doors', 'batteries'] })).ok,
    ).toBe(true);
    await command(host.socket, { type: 'ready', ready: true });
    expect((await command(host.socket, { type: 'start' })).ok).toBe(true);
    expect(room.phase).toBe('vote');
    expect(room.game).toBe('doors');
    expect((await command(host.socket, { ...change, playerId: hardBot.id })).error).toBe('MATCH_ACTIVE');
    expect(hardBot.botDifficulty).toBe('hard');
    expect(
      (await command(host.socket, { type: 'playlist', playlist: ['tiles'] })).error,
    ).toBe('MATCH_ACTIVE');
    expect((await command(host.socket, { type: 'leave' })).ok).toBe(true);
    expect(server.rooms.has(code)).toBe(false);
  });
  it('matches simultaneous guests in a public lobby and skips private and active rooms', async () => {
    const privateHost = await guest();
    const [a, b, newcomer] = await Promise.all([guest(), guest(), guest()]);
    const skin = 'classic';
    const quickMatch = (socket: Socket, name: string) =>
      command(socket, { type: 'quickMatch', name, skin });
    try {
      const privateRoom = await command(privateHost.socket, { type: 'create', name: 'Private', skin });
      const [first, second] = await Promise.all([quickMatch(a.socket, 'Ada'), quickMatch(b.socket, 'Sam')]);
      expect(first.ok).toBe(true);
      expect(second).toEqual(first);
      expect(first.code).not.toBe(privateRoom.code);
      await Promise.all([a, b].map(({ socket }) => command(socket, { type: 'ready', ready: true })));
      const starts = await Promise.all([a, b].map(({ socket }) => command(socket, { type: 'start' })));
      expect(starts.filter((ack) => ack.ok)).toHaveLength(1);
      const next = await quickMatch(newcomer.socket, 'Jo');
      expect(next.ok).toBe(true);
      expect(next.code).not.toBe(first.code);
    } finally {
      await Promise.all([privateHost, a, b, newcomer].map(({ socket }) => command(socket, { type: 'leave' })));
    }
  });
  it('isolates synthetic sessions and keeps saved checks out of rankings and rewards', async () => {
    const [host, peer, normal] = await Promise.all([guest(true), guest(true), guest()]);
    const data = { name: 'Test host', skin: 'classic' };
    expect((await command(host.socket, { ...data, type: 'quickMatch' })).ok).toBe(false);
    const { code } = await command(host.socket, { ...data, type: 'create', training: false });
    const join = { type: 'join', code, name: 'Test guest', skin: 'classic' };
    expect((await command(normal.socket, join)).error).toBe('ROOM_NOT_FOUND');
    expect((await command(peer.socket, join)).ok).toBe(true);
    const room = server.rooms.get(code!)!;
    expect(room.smokeTest).toBe(true);
    for (const client of [host, peer]) await command(client.socket, { type: 'ready', ready: true });
    expect((await command(host.socket, { type: 'start' })).ok).toBe(true);
    const now = Date.now();
    room.playlist = ['tiles'];
    closeVote(room, now);
    beginRound(room, now);
    room.players[1].eliminatedAt = now;
    finishRound(room, now);
    room.endsAt = now;
    await expect.poll(() => room.saved).toBe('local');
    const response = await fetch(url + '/api/history?leaderboard=1', { headers: { Cookie: host.cookie } });
    const history = await response.json();
    expect(history.recent[0]).toMatchObject({ matchId: room.matchId, score: room.players[0].score });
    expect(history.unlocked).toEqual([]);
    expect(history.leaderboard.some((row: { you: boolean }) => row.you)).toBe(false);
    for (const client of [peer, host]) await command(client.socket, { type: 'leave' });
  });
  it('ranks human matches and enforces achievement cosmetics at room admission', async () => {
    const [winner, rival, outsider] = await Promise.all([guest(), guest(), guest()]);
    const create = (socket: Socket, skin: string) => command(socket, { type: 'create', name: 'Ranked', skin });
    expect((await create(winner.socket, 'eclipse')).error).toBe('SKIN_LOCKED');
    const players = [
      { id: winner.id, name: 'Champion', skin: 'crown', playing: true, score: 15 },
      { id: rival.id, name: 'Rival', playing: true, score: 9 },
    ];
    const result = {
      matchId: randomUUID(), code: 'ABC234', phase: 'finished', serverTime: Date.now(), players,
      history: ['tiles', 'batteries', 'doors'].map((game) => ({
        game, standings: [{ id: winner.id, rank: 1 }, { id: rival.id, rank: 2 }],
      })),
    } as Snapshot;
    await server.store.save({
      ...result, matchId: randomUUID(),
      players: [{ ...result.players[0], id: outsider.id }, { ...result.players[1], bot: true }],
    });
    await server.store.save(result);
    await server.store.save(result);
    expect((await create(outsider.socket, 'champion')).error).toBe('SKIN_LOCKED');
    const room = [...server.rooms.values()].find((r) => !r.training && r.players.length < CONFIG.maxPlayers)!;
    expect(await command(winner.socket, {
      type: 'join', code: room.code, name: 'Champion', skin: 'eclipse',
    })).toMatchObject({ ok: true });
    const response = await fetch(`${url}/api/history?leaderboard=1`, { headers: { Cookie: winner.cookie } });
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.unlocked).toEqual(['champion', 'eclipse']);
    expect(data.competition).toBeUndefined();
    const getCompetition = async () => (await fetch(`${url}/api/history?competition=1`, {
      headers: { Cookie: winner.cookie },
    })).json();
    const first = await getCompetition();
    expect(first.competition).toMatchObject({
      matches: 1, tier: 'bronze',
      rivals: [{name:'Rival',wins:1,losses:0,draws:0,recent:[{mine:15,theirs:9}]}],
    });
    const xp = first.recent.find((entry: { matchId: string }) => entry.matchId === result.matchId).xp;
    expect(xp.match).toBe(50);
    expect(first.competition.xp).toBe(50 + xp.bonus);
    expect(first.competition.level).toBe(xp.bonus === 50 ? 2 : 1);
    expect((await getCompetition()).competition.xp).toBe(first.competition.xp);
    expect(JSON.stringify(first.competition)).not.toContain(rival.id);
    expect(data.leaderboard[0]).toEqual({ name: 'Champion', skin: 'crown', wins: 1, points: 15, matches: 1, you: true });
    expect(data.leaderboard.find((row: { name: string }) => row.name === 'Rival')?.skin).toBe('classic');
    await command(winner.socket, { type: 'leave' });
  });
  it('validates cosmetics, grants knockout and pass skins independently of wins and rejects bot results', async () => {
    const [host, rival] = await Promise.all([guest(), guest()]);
    const create = { type: 'create', name: 'Host', skin: 'orbit', flair: 6 };
    const code = (await command(host.socket, create)).code!;
    const room = server.rooms.get(code)!;
    expect(room.players[0]).toMatchObject({ skin: 'orbit', flair: 6 });
    await command(rival.socket, { type: 'join', code, name: 'Rival', skin: 'ember', flair: 15 });
    const change = (skin: string, flair: number) => command(rival.socket, { type: 'appearance', skin, flair });
    expect((await change('frost', 3)).error).toBe('SKIN_LOCKED');
    expect((await change('orbit', 16)).error).toBe('INVALID_COMMAND');
    expect(room.players[1]).toMatchObject({ skin: 'ember', flair: 15 });
    const result = snapshot(room, Date.now());
    result.matchId = randomUUID();
    result.phase = 'finished';
    result.players.forEach((p, i) => Object.assign(p, { playing: true, score: i ? 3 : 7 }));
    result.history = (['push', 'bomb'] as const).map(game => ({
      game, rule: 0, vote: { counts: [2,0], selected: 0, minority: [], tied: false },
      standings: result.players.map(({id, name}, i) => ({
        id, name, rank: i + 1, points: 5 - i, value: 10 - i,
        ...(game === 'push' ? { knockouts: i } : { passes: i }),
      })),
    }));
    await server.store.save({ ...result, matchId: randomUUID(), training: true });
    await server.store.save({ ...result, matchId: randomUUID(), smokeTest: true });
    await server.store.save({ ...result, matchId: randomUUID(), players: [{...result.players[0], bot: true}, result.players[1]] });
    expect((await server.store.history(rival.id)).unlocked).toEqual([]);
    await server.store.save(result);
    expect((await server.store.history(rival.id)).unlocked).toEqual(['frost', 'volt']);
    expect((await server.store.history(host.id)).unlocked).toEqual(['champion']);
    expect((await change('frost', 9)).ok).toBe(true);
    expect(room.players[1]).toMatchObject({ skin: 'frost', flair: 9 });
    expect((await change('volt', 0)).ok).toBe(true);
    expect(room.players[1].flair).toBeUndefined();
    for (const client of [rival, host]) await command(client.socket, { type: 'leave' });
  });
  it('keeps the podium after a departure and scopes rematch requests to one match', async () => {
    const host = await guest(), friend = await guest(), third = await guest();
    const code = (await command(host.socket, {
      type: 'create', name: 'First', skin: 'classic', flair: 11, training: false,
    })).code!;
    const room = server.rooms.get(code)!;
    for (const player of [friend, third]) {
      await command(player.socket, {
        type: 'join', code, name: player === friend ? 'Second' : 'Third', skin: 'classic',
      });
    }
    await command(host.socket, { type: 'playlist', playlist: ['batteries'] });
    for (const player of [host, friend, third]) {
      await command(player.socket, { type: 'ready', ready: true });
    }
    expect((await command(host.socket, { type: 'start' })).ok).toBe(true);
    const request = { type: 'requestRematch', matchId: room.matchId, requested: true };
    expect((await command(friend.socket, request)).error).toBe('STALE_COMMAND');
    closeVote(room, Date.now());
    beginRound(room, Date.now());
    room.players[0].roundValue = 10;
    finishRound(room, Date.now());
    room.endsAt = Date.now();
    await expect.poll(() => room.phase).toBe('finished');
    const card = resultCardSvg(snapshot(room, Date.now()), 'en');
    expect(card).toContain('First');
    expect((await command(friend.socket, { ...request, matchId: randomUUID() })).error).toBe('STALE_COMMAND');
    expect((await command(friend.socket, request)).ok).toBe(true);
    expect((await command(friend.socket, { type: 'rematch' })).error).toBe('HOST_ONLY');
    expect(room.players[1].rematchRequested).toBe(true);
    expect(room.matchId).toBe(request.matchId);
    await command(host.socket, { type: 'leave' });
    expect(room.hostId).toBe(friend.id);
    expect(room.players).toHaveLength(2);
    expect(room.finalists?.find(p => p.id === host.id)?.flair).toBe(11);
    expect(room.finalists?.find(p => p.id === host.id)?.matchXp).toBe(40);
    expect(resultCardSvg(snapshot(room, Date.now()), 'en')).toEqual(card);
    expect((await command(friend.socket, { type: 'rematch' })).ok).toBe(true);
    expect(room.finalists).toBeUndefined();
    expect(room.players.some((p) => p.rematchRequested)).toBe(false);
    expect(room.matchId).not.toBe(request.matchId);
  });
  it('locks cup entry, transfers the host, rejects duplicate legs and reopens the same room', async () => {
    const [host, peer, third, late] = await Promise.all([guest(), guest(), guest(), guest()]);
    const profile = { name: 'Player', skin: 'classic' };
    const code = (await command(host.socket, { type: 'create', ...profile })).code!;
    const room = server.rooms.get(code)!;
    const join = { type: 'join', code, ...profile };
    for (const p of [peer, third]) expect((await command(p.socket, join)).ok).toBe(true);
    const cup = { type: 'tournament', total: 2 };
    expect((await command(peer.socket, cup)).error).toBe('HOST_ONLY');
    expect((await command(host.socket, cup)).ok).toBe(true);
    expect((await command(host.socket, { type: 'addBot' })).error).toBe('TOURNAMENT_HUMANS');
    await command(host.socket, { type: 'playlist', playlist: ['batteries'] });
    for (const p of [host,peer,third]) await command(p.socket, { type:'ready', ready:true });
    expect((await command(host.socket, { type: 'start' })).ok).toBe(true);
    expect((await command(late.socket, join)).error).toBe('TOURNAMENT_LOCKED');
    expect((await command(host.socket, cup)).ok).toBe(false);
    async function finish() {
      closeVote(room, Date.now());
      beginRound(room, Date.now());
      room.players.find(p => p.id === peer.id)!.roundValue = 10;
      finishRound(room, Date.now());
      room.endsAt = Date.now();
      await expect.poll(() => room.saved).toBe('local');
    }
    await finish();
    expect((await command(host.socket, { type: 'leave' })).ok).toBe(true);
    expect(room.hostId).toBe(peer.id);
    expect((await command(peer.socket, { type: 'start' })).error).toBe('STALE_COMMAND');
    const next = { type:'rematch', matchId:room.matchId, id:randomUUID() };
    expect((await command(peer.socket, next)).ok).toBe(true);
    const second = room.matchId;
    expect((await command(peer.socket, next)).ok).toBe(true);
    expect(room.matchId).toBe(second);
    await finish();
    expect(room.tournament?.standings[0]).toMatchObject({ id:peer.id, points:10, award:50 });
    expect((await command(peer.socket, {...next, id:randomUUID()})).error).toBe('STALE_COMMAND');
    expect((await command(peer.socket, {type:'rematch', matchId:second})).error).toBe('TOURNAMENT_OVER');
    const reset = { type:'tournamentLobby', matchId:second };
    expect((await command(third.socket, reset)).error).toBe('HOST_ONLY');
    expect((await command(peer.socket, reset)).ok).toBe(true);
    expect(room.phase).toBe('lobby');
    expect((await command(late.socket, join)).ok).toBe(true);
    for (const p of [peer,third,late]) await command(p.socket, {type:'leave'});
  });
  it('drains active games before shutdown and rejects new admission', async () => {
    const actor = await guest();
    let drained = false;
    const waiting = server.drain(1500).then((value) => {
      drained = value;
      return value;
    });
    expect(
      (
        await command(actor.socket, {
          type: 'create',
          name: 'Wait',
          skin: 'classic',
          training: false,
        })
      ).error,
    ).toBe('MAINTENANCE');
    expect(drained).toBe(false);
    for (const room of server.rooms.values()) room.phase = 'cancelled';
    expect(await waiting).toBe(true);
    expect((await fetch(`${url}/ready`)).status).toBe(503);
    expect((await fetch(`${url}/health`)).status).toBe(200);
  });
});
