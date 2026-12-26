import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  beginRound,
  closeVote,
  createRoom,
  finishRound,
  restorePlayer,
  startMatch,
  step,
} from '../apps/server/src/engine';
import { configureTournament, returnToLobby, withdraw } from '../apps/server/src/tournament';
import {
  CONFIG,
  commandSchema,
  compactFrame,
  expandFrame,
  makePlayer,
  snapshot,
  TOURNAMENT_LENGTHS,
  type Room,
} from '../packages/shared/src/index';

const now = 1700000000000;
function roomFor(count: number, total: 2 | 3 | 5 = 2) {
  const room = createRoom('TEST22', randomUUID(), 'Lina', 'orbit', now);
  for (let i = 1; i < count; i++)
    room.players.push(makePlayer(randomUUID(), 'Guest' + i, i, 'classic', now));
  room.playlist = ['batteries'];
  configureTournament(room, total);
  room.players.forEach((p) => (p.ready = true));
  return room;
}

function play(room: Room, at: number, winner = 0) {
  startMatch(room, at);
  closeVote(room, at + 8000);
  beginRound(room, at + 10000);
  room.players[winner].roundValue = 10;
  finishRound(room, at + 11000);
  step(room, room.endsAt, 0.03);
  expect(room.phase).toBe('finished');
  room.saved = 'saved';
  return snapshot(room, at + 16000);
}

describe('Friends Cup', () => {
  it('adds all rounds once per match and cancels without an award when a player leaves mid-match', () => {
    const room = roomFor(2);
    room.playlist = ['batteries', 'batteries'];
    startMatch(room, now);
    for (let i = 0; i < 2; i++) {
      const start = room.phaseStartedAt;
      closeVote(room, start + 8000);
      beginRound(room, start + 10000);
      room.players[0].roundValue = 3;
      finishRound(room, start + 11000);
      step(room, room.endsAt, 0.03);
      expect(room.tournament?.completed).toBe(i);
    }
    expect(room.tournament?.standings.map((p) => p.points)).toEqual([10, 6]);
    room.saved = 'saved';
    startMatch(room, now + 40000);
    room.players[1].connected = false;
    room.players[1].disconnectedAt = now + 41000;
    step(room, now + 41000 + CONFIG.reconnectMs, 0.03);
    expect(room.phase).toBe('cancelled');
    expect(room.tournament?.cancelled).toBe(true);
    expect(room.tournament?.standings.some((p) => p.award)).toBe(false);
    returnToLobby(room);
    expect(room.phase).toBe('lobby');
  });
  it.each(TOURNAMENT_LENGTHS)(
    'totals %i matches for six people and only credits the last one',
    (total) => {
      const room = roomFor(6, total);
      for (let i = 0; i < total; i++) {
        const result = play(room, now + i * 20000);
        expect(result.tournament?.completed).toBe(i + 1);
        expect(result.tournament?.standings).toHaveLength(6);
        expect(result.tournament?.standings[0].points).toBe(5 * (i + 1));
        expect(result.tournament?.standings[0].award).toBe(i + 1 === total ? 50 : undefined);
        step(room, now + i * 20000 + 17000, 0.03);
        expect(room.tournament?.completed).toBe(i + 1);
      }
      expect(room.tournament?.standings.slice(1).every((p) => p.award === 15)).toBe(true);
      expect(() => startMatch(room, now + 999999)).toThrow('TOURNAMENT_OVER');
      returnToLobby(room);
      expect(room.tournament).toBeUndefined();
      expect(room.players.every((p) => !p.ready && !p.score)).toBe(true);
    },
  );
  it('shares the title on equal totals and does not alter saved legs or the final trophy after departure', () => {
    const room = roomFor(2);
    const first = play(room, now);
    room.saved = 'pending';
    expect(() => startMatch(room, now + 19000)).toThrow('TOURNAMENT_SAVING');
    room.saved = 'local';
    expect(() => returnToLobby(room)).toThrow('STALE_COMMAND');
    const last = play(room, now + 20000, 1);
    expect(last.tournament?.standings.map((p) => [p.points, p.award])).toEqual([
      [8, 50],
      [8, 50],
    ]);
    withdraw(room, room.hostId);
    expect(room.tournament?.standings[0].award).toBe(50);
    expect(first.tournament?.standings.map((p) => [p.points, p.award])).toEqual([
      [5, undefined],
      [3, undefined],
    ]);
  });
  it('keeps the table out of live frames even for six players', () => {
    const room = roomFor(6);
    startMatch(room, now);
    const frame = compactFrame(snapshot(room, now));
    expect(frame).not.toHaveProperty('tournament');
    expect(expandFrame(frame).leg).toEqual([1, 2]);
    const ordinary = compactFrame(snapshot({ ...room, tournament: undefined }, now));
    expect(ordinary).not.toHaveProperty('leg');
    expect(JSON.stringify(frame).length - JSON.stringify(ordinary).length).toBeLessThan(16);
  });
  it('waits for the disconnected seat and preserves totals on a short reconnect', () => {
    const room = roomFor(2);
    play(room, now);
    const player = room.players[1];
    player.connected = false;
    player.disconnectedAt = now + 17000;
    expect(() => startMatch(room, now + 18000)).toThrow('TOURNAMENT_WAIT');
    restorePlayer(room, player, now + 19000);
    expect(play(room, now + 20000).tournament?.standings[1]).toMatchObject({
      points: 6,
      award: 15,
    });
  });
  it('disqualifies an expired seat, keeps others playing and never rewards a walkover', () => {
    for (const count of [2, 3]) {
      const room = roomFor(count);
      play(room, now);
      const player = room.players[0];
      player.connected = false;
      player.disconnectedAt = now + 17000;
      step(room, player.disconnectedAt + CONFIG.reconnectMs, 0.03);
      expect(room.tournament?.standings.find((row) => row.id === player.id)?.withdrawn).toBe(true);
      if (count === 2) {
        expect(room.tournament?.cancelled).toBe(true);
        expect(room.tournament?.standings.some((p) => p.award)).toBe(false);
      } else {
        const result = play(room, now + 40000, 1);
        expect(result.tournament?.standings.find((p) => p.id === player.id)?.award).toBeUndefined();
        expect(result.tournament?.standings[0].id).toBe(room.players[1].id);
      }
    }
  });
  it('blocks bots, test rooms and invalid sizes; changing mode clears readiness', () => {
    const room = roomFor(2);
    for (const prop of ['training', 'smokeTest', 'publicRoom'] as const)
      expect(() => configureTournament({ ...room, [prop]: true }, 2)).toThrow('TOURNAMENT_PRIVATE');
    configureTournament(room, 0);
    expect(room.players.every((p) => !p.ready)).toBe(true);
    room.players[1].bot = true;
    expect(() => configureTournament(room, 3)).toThrow('TOURNAMENT_HUMANS');
    for (const total of [-1, 1, 4, 6, 20, 2.5, '2'])
      expect(commandSchema.safeParse({ id: randomUUID(), type: 'tournament', total }).success).toBe(
        false,
      );
  });
});
