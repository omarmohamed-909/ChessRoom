import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mkdtemp, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { Store } from '../../apps/server/src/store';
import { makeServer } from '../../apps/server/src/app';
import { beginRound, closeVote, createRoom, finishRound, startMatch, step } from '../../apps/server/src/engine';
import { configureTournament } from '../../apps/server/src/tournament';
import { makePlayer, snapshot } from '../../packages/shared/src/index';
import { SignJWT } from 'jose';
import { mongoFixture, mongoProxy } from '../helpers/mongo';
import { io } from 'socket.io-client';

let fixture: Awaited<ReturnType<typeof mongoFixture>>, reader: mongoose.Connection;
const stores: Store[] = [];
async function store(uri = fixture.uri) {
  const value = new Store({ uri, selectionTimeoutMs: 500 });
  stores.push(value);
  await value.init();
  return value;
}
beforeAll(async () => {
  fixture = await mongoFixture();
  reader = await mongoose.createConnection(fixture.uri).asPromise();
});
afterAll(async () => {
  await Promise.all(stores.map((s) => s.close()));
  await reader?.close();
  await fixture?.stop();
});
describe('real MongoDB persistence', () => {
  it('keeps the cup bonus once across duplicate writes, restarts and history pagination', async () => {
    const db = await store();
    const host = randomUUID(), peer = randomUUID();
    const now = Date.now() - 60000;
    const room = createRoom('CUP234', host, 'Host', 'classic', now);
    room.players.push(makePlayer(peer, 'Peer', 1, 'classic', now));
    room.playlist = ['batteries'];
    configureTournament(room, 2);
    for (const p of room.players) p.ready = true;
    for (const at of [now, now + 20000]) {
      startMatch(room, at);
      closeVote(room, at + 8000);
      beginRound(room, at + 10000);
      room.players[0].roundValue = 10;
      finishRound(room, at + 11000);
      step(room, room.endsAt, 0.03);
      const result = snapshot(room, at + 16000);
      await Promise.all([db.save(result), db.save(result)]);
      room.saved = 'saved';
    }
    const fresh = await store();
    for (const [id, award, base] of [[host, 50, 80], [peer, 15, 40]] as const) {
      const data = await fresh.history(id, 10, true);
      expect(data.recent.map(e => e.xp?.tournament)).toEqual([award, undefined]);
      const daily = data.recent.reduce((sum, e) => sum + e.xp!.bonus, 0);
      expect(data.competition!.xp).toBe(base + daily + award);
      expect((await fresh.history(id, 1, true)).competition!.xp).toBe(data.competition!.xp);
      expect(data.competition!.matches).toBe(2);
    }
  });
  it.each(['outage', 'lost acknowledgement'])(
    'recovers one pending result after shutdown and %s',
    async (fault) => {
      const proxy = await mongoProxy(fixture.uri);
      const dataDir = await mkdtemp(join(tmpdir(), 'chaos-recovery-'));
      const boot = async () => {
        const app = await makeServer({ store: { uri: proxy.uri, dataDir, selectionTimeoutMs: 500 } });
        await new Promise<void>((resolve) => app.http.listen(0, '127.0.0.1', resolve));
        return app;
      };
      let server = await boot();
      try {
        const now = Date.now();
        const room = createRoom('REC234', randomUUID(), 'Host', 'classic', now);
        room.players.push(makePlayer(randomUUID(), 'Peer', 1, 'classic', now));
        room.players.forEach((p) => p.ready = true);
        room.playlist = ['tiles'];
        startMatch(room, now);
        closeVote(room, now);
        beginRound(room, now);
        room.players[1].eliminatedAt = now;
        finishRound(room, now);
        const matchId = room.matchId!;
        const score = room.players[0].score;
        const save = server.store.save.bind(server.store);
        const attempt = vi.spyOn(server.store, 'save');
        if (fault === 'outage') await proxy.stop();
        else attempt.mockImplementation(async (result) => {
          await save(result);
          throw new Error('simulated lost acknowledgment');
        });
        room.endsAt = now;
        server.rooms.set(room.code, room);
        await expect.poll(() => attempt.mock.calls.length).toBeGreaterThan(0);
        expect(room.saved).toBe('pending');
        expect(await server.drain(75)).toBe(false);
        await server.close();
        expect(room.saved).toBe('pending');
        const directory = server.store.pendingDirectory;
        expect(await readdir(directory)).toEqual([matchId + '.json']);
        const count = () => reader.db!.collection('matches').countDocuments({ matchId });
        expect(await count()).toBe(fault === 'outage' ? 0 : 1);
        if (fault === 'outage') await proxy.start();
        server = await boot();
        expect(await server.drain(5000)).toBe(true);
        expect(await count()).toBe(1);
        expect(await readdir(directory)).toEqual([]);
        const history = await server.store.history(room.hostId);
        expect(history.stats).toMatchObject({ matches: 1, points: score });
        expect(history.recent[0]).toMatchObject({ matchId, score, players: 2 });
      } finally {
        await server.close();
        await proxy.stop();
      }
    },
  );
  it('returns the same guest history on two live instances sharing a database', async () => {
    const original = process.env.SESSION_SECRET;
    process.env.SESSION_SECRET = randomUUID();
    const servers: Awaited<ReturnType<typeof makeServer>>[] = [];
    try {
      const urls: string[] = [];
      for (let i = 0; i < 2; i++) {
        const server = await makeServer({ store: { uri: fixture.uri, production: true } });
        servers.push(server);
        await new Promise<void>((resolve) => server.http.listen(0, '127.0.0.1', resolve));
        urls.push(`http://127.0.0.1:${(server.http.address() as { port: number }).port}`);
      }
      const response = await fetch(urls[0] + '/api/session', { method: 'POST' });
      const cookie = response.headers.getSetCookie()[0].split(';')[0];
      const { id } = await response.json();
      const room = createRoom('ABC234', id, 'Guest', 'classic', Date.now(), true);
      startMatch(room, Date.now());
      room.phase = 'finished';
      const result = snapshot(room, Date.now());
      await servers[0].store.save(result);
      for (const url of [urls[1], urls[0], urls[1]]) {
        const history = await fetch(url + '/api/history', { headers: { Cookie: cookie } });
        expect(history.status).toBe(200);
        expect(await history.json()).toMatchObject({
          stats: { matches: 1 },
          recent: [{ matchId: result.matchId }],
        });
      }
    } finally {
      if (original === undefined) delete process.env.SESSION_SECRET;
      else process.env.SESSION_SECRET = original;
      await Promise.all(servers.map((s) => s.close()));
    }
  });
  it('restores a linked profile from the same signed cookie after an application restart', async () => {
    const original = process.env.SESSION_SECRET;
    process.env.SESSION_SECRET = 'mongo-restart-test-secret-only-not-for-production';
    let server: Awaited<ReturnType<typeof makeServer>> | undefined;
    async function boot() {
      server = await makeServer({ store: { uri: fixture.uri, selectionTimeoutMs: 500 } });
      await new Promise<void>((resolve) => server!.http.listen(0, '127.0.0.1', resolve));
      return `http://127.0.0.1:${(server.http.address() as { port: number }).port}`;
    }
    try {
      let url = await boot();
      const response = await fetch(`${url}/api/session`, { method: 'POST' }),
        cookie = response.headers.getSetCookie()[0].split(';')[0],
        guest = (await response.json()) as { id: string };
      await server!.store.skin(guest.id, 'headphones');
      await server!.store.link(
        guest.id,
        randomUUID(),
        'restart@example.invalid',
        'Returning player',
      );
      await server!.close();
      server = undefined;
      url = await boot();
      const stale = await fetch(`${url}/api/history`, { headers: { Cookie: cookie } });
      expect(stale.status).toBe(401);
      const signed = await new SignJWT({ linked: true })
        .setIssuer('chaos-room')
        .setSubject(guest.id)
        .setProtectedHeader({ alg: 'HS256' })
        .setExpirationTime('1h')
        .sign(new TextEncoder().encode(process.env.SESSION_SECRET));
      const restored = await fetch(`${url}/api/session`, {
        method: 'POST',
        headers: { Cookie: 'chaos_session=' + signed },
      });
      expect(await restored.json()).toMatchObject({
        id: guest.id,
        storage: 'mongo',
        user: { name: 'Returning player', skin: 'headphones' },
      });
    } finally {
      await server?.close();
      if (original === undefined) delete process.env.SESSION_SECRET;
      else process.env.SESSION_SECRET = original;
    }
  });
  it('combines guest progress once, preferring the original Google seat while preserving rewards', async () => {
    const db = await store(),
      account = randomUUID(),
      guest = randomUUID(),
      sub = randomUUID(),
      other = randomUUID();
    await db.link(account, sub, 'a@example.invalid', 'Original');
    async function match(a: string, b: string, score: number, opponent: number) {
      const room = createRoom('ABC234', a, 'A', 'classic', Date.now());
      room.players.push(makePlayer(b, 'B', 1, 'sprout', Date.now()));
      room.players.forEach((p) => (p.ready = true));
      startMatch(room, Date.now());
      room.players[0].score = score;
      room.players[1].score = opponent;
      room.phase = 'finished';
      room.history = [
        {
          game: 'tiles',
          rule: 0,
          vote: { counts: [1, 1], selected: 0, minority: [], tied: true },
          standings: [],
        },
      ];
      await db.save(snapshot(room, Date.now()));
      return room.matchId;
    }
    await match(account, other, 4, 6);
    await match(guest, other, 3, 5);
    const shared = await match(guest, account, 10, 2);
    await db.leaderboard(guest);
    await db.link(guest, sub, 'a@example.invalid', 'Original');
    await db.link(guest, sub, 'a@example.invalid', 'Original');
    const history = await db.history(account);
    expect(history.stats).toMatchObject({ matches: 3, points: 9, wins: 0 });
    expect(history.recent.find((m) => m.matchId === shared)?.score).toBe(2);
    expect(history.unlocked).toContain('champion');
    expect(await db.canEquip(account, 'champion')).toBe(true);
    expect((await db.leaderboard(account)).find((row) => row.you)).toMatchObject({
      matches: 3,
      points: 9,
      wins: 0,
    });
    expect((await db.history(other)).stats).toMatchObject({ matches: 2, points: 11 });
    const myProgress = (await db.history(account, 10, true)).competition!;
    expect(myProgress.matches).toBe(2);
    expect(myProgress.rivals).toMatchObject([{wins:0,losses:2,draws:0}]);
    const opponent = (await db.history(other, 10, true)).competition!;
    expect(opponent.rivals).toMatchObject([{wins:2,losses:0,draws:0}]);
    expect(JSON.stringify(opponent)).not.toContain(guest);
    await expect(db.link(guest, randomUUID(), 'x@example.invalid', 'Other')).rejects.toThrow(
      'ACCOUNT_ALREADY_LINKED',
    );
    const fresh = await store();
    expect((await fresh.history(account)).stats).toEqual(history.stats);
    expect((await fresh.history(account, 10, true)).competition!.xp).toBe(myProgress.xp);
  });
  it('upserts one immutable, confirmed result across concurrent saves and an app restart', async () => {
    const first = await store();
    const room = createRoom('ABC234', randomUUID(), 'عمر', 'classic', Date.now(), true);
    startMatch(room, Date.now());
    room.phase = 'finished';
    room.saved = 'pending';
    const result = snapshot(room, Date.now());
    await Promise.all(Array.from({ length: 8 }, () => first.save(result)));
    await first.close();
    const restarted = await store();
    await restarted.save({ ...result, players: [] });
    const rows = await reader.db!.collection('matches').find({ matchId: result.matchId }).toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0].result.saved).toBe('saved');
    expect(rows[0].result.players).toHaveLength(1);
  });
  it('persists a guest appearance and links it to a canonical Google account', async () => {
    const db = await store(),
      guest = randomUUID(),
      googleSub = randomUUID();
    await db.skin(guest, 'crown', 11);
    const linked = await db.link(guest, googleSub, 'test@example.invalid', 'Test');
    expect(linked?.id).toBe(guest);
    await db.close();
    const restarted = await store();
    expect(await restarted.user(guest)).toMatchObject({ skin: 'crown', flair: 11 });
    const other = randomUUID();
    await restarted.skin(other, 'ninja', 6);
    const merged = await restarted.link(other, googleSub, 'test@example.invalid', 'Test');
    expect(merged?.id).toBe(guest);
    expect(merged?.skin).toBe('ninja');
    expect(merged?.flair).toBe(6);
    await expect(
      restarted.link(guest, 'another-google-id', 'test2@example.invalid', 'Other'),
    ).rejects.toThrow('ACCOUNT_ALREADY_LINKED');
  });
  it('handles two simultaneous first links without creating duplicate accounts', async () => {
    const db = await store(),
      sub = randomUUID();
    const results = await Promise.all([
      db.link(randomUUID(), sub, 'race@example.invalid', 'A'),
      db.link(randomUUID(), sub, 'race@example.invalid', 'B'),
    ]);
    expect(results[0]?.id).toBe(results[1]?.id);
    expect(await reader.db!.collection('users').countDocuments({ googleSub: sub })).toBe(1);
  });
  it('allows only one Google account to claim a guest across instances', async () => {
    const a = await store(),
      b = await store(),
      guest = randomUUID();
    const subs = [randomUUID(), randomUUID()];
    await Promise.all(subs.map((sub) => a.link(randomUUID(), sub, 'a@example.invalid', 'A')));
    const attempts = await Promise.allSettled(
      [a, b].map((db, i) => db.link(guest, subs[i], 'a@example.invalid', 'A')),
    );
    expect(attempts.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(attempts.filter((x) => x.status === 'rejected')).toHaveLength(1);
  });
  it('keeps independent stores connected when one store closes', async () => {
    const a = await store(),
      b = await store();
    await a.close();
    expect(a.healthy()).toBe(false);
    expect(b.healthy()).toBe(true);
    const id = randomUUID();
    await b.skin(id, 'sprout');
    expect((await b.user(id))?.skin).toBe('sprout');
  });
  it('fails writes on outage and saves after recovery without inventing success', async () => {
    const proxy = await mongoProxy(fixture.uri);
    const db = await store(proxy.uri);
    const room = createRoom('ABC234', randomUUID(), 'Test', 'classic', Date.now(), true);
    startMatch(room, Date.now());
    const result = snapshot(room, Date.now());
    try {
      await proxy.stop();
      await expect(db.save(result)).rejects.toThrow();
      expect(
        await reader.db!.collection('matches').countDocuments({ matchId: result.matchId }),
      ).toBe(0);
      await proxy.start();
      await expect
        .poll(
          async () => {
            try {
              await db.save(result);
              return true;
            } catch {
              return false;
            }
          },
          { timeout: 15000 },
        )
        .toBe(true);
      expect(
        await reader.db!.collection('matches').countDocuments({ matchId: result.matchId }),
      ).toBe(1);
    } finally {
      await db.close();
      await proxy.stop();
    }
  });
  it('reports database health and rejects new matches while the database is unavailable', async () => {
    const proxy = await mongoProxy(fixture.uri),
      server = await makeServer({ store: { uri: proxy.uri, selectionTimeoutMs: 500 } });
    await new Promise<void>((resolve) => server.http.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${(server.http.address() as { port: number }).port}`;
    const session = await fetch(`${url}/api/session`, { method: 'POST' }),
      cookie = session.headers.getSetCookie()[0].split(';')[0];
    const socket = io(url, {
      transports: ['websocket'],
      extraHeaders: { Cookie: cookie },
      autoConnect: false,
    });
    const command = (data: Record<string, unknown>) =>
      socket.timeout(3000).emitWithAck('command', { id: randomUUID(), ...data });
    try {
      await new Promise<void>((resolve, reject) => {
        socket.once('connect', () => resolve());
        socket.once('connect_error', reject);
        socket.connect();
      });
      await command({ type: 'create', name: 'Test', skin: 'classic', training: true });
      expect((await fetch(`${url}/ready`)).status).toBe(200);
      await proxy.stop();
      await expect(server.store.user(randomUUID())).rejects.toThrow();
      await expect.poll(() => server.store.healthy(), { timeout: 15000 }).toBe(false);
      expect((await fetch(`${url}/ready`)).status).toBe(503);
      expect((await fetch(`${url}/health`)).status).toBe(200);
      expect((await command({ type: 'start' })).error).toBe('SERVICE_UNAVAILABLE');
      await command({ type: 'leave' });
      expect(
        (await command({ type: 'create', name: 'Test', skin: 'classic', training: false })).error,
      ).toBe('SERVICE_UNAVAILABLE');
    } finally {
      socket.disconnect();
      await server.close();
      await proxy.stop();
    }
  });
});
