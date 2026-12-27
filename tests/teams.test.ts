import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import {
  CONFIG,
  GAMES,
  commandSchema,
  compactFrame,
  expandFrame,
  leadingTeam,
  makePlayer,
  matchXP,
  snapshot,
  teamTotals,
  type Room,
  type Team,
} from '../packages/shared/src/index';
import {
  addBotToRoom,
  beginRound,
  closeVote,
  createRoom,
  finishRound,
  restorePlayer,
  startMatch,
  step,
} from '../apps/server/src/engine';
import { chooseTeam, configureTeams, shuffleTeams, swapTeams } from '../apps/server/src/teams';
import {
  configureTournament,
  returnTeamToLobby,
  returnToLobby,
} from '../apps/server/src/tournament';
import { CompetitionLog } from '../apps/server/src/competition';
import { earnedRewards, summarize } from '../apps/server/src/history';
import { resultCardSvg } from '../apps/web/src/lib/resultCard';
import { podiumOrder } from '../apps/web/src/components/podium';

const now = 1700000000000;
function lobby(size: 2 | 3, humans = size * 2) {
  const room = createRoom('TEAMSX', randomUUID(), 'Host', 'classic', now);
  for (let i = 1; i < humans; ++i)
    room.players.push(makePlayer(randomUUID(), 'Friend ' + i, i, 'orbit', now));
  configureTeams(room, size);
  return room;
}
const side = (room: Room, team: Team) => room.players.filter((p) => p.team === team);
function leg(room: Room, at: number, blue: number[], orange: number[]) {
  room.playlist = ['batteries'];
  for (const p of room.players) p.ready = true;
  startMatch(room, at);
  closeVote(room, at + 8000);
  beginRound(room, at + 10000);
  for (const team of ['blue', 'orange'] as const)
    side(room, team).forEach((p, i) => {
      p.roundValue = (team === 'blue' ? blue : orange)[i];
    });
  finishRound(room, at + 11000);
  step(room, room.endsAt, 0);
  expect(room.phase).toBe('finished');
  room.saved = 'saved';
  return snapshot(room, at + 16000);
}

it('rejects malformed, public, training and incomplete team starts and preserves the previous mode', () => {
  const room = lobby(3, 5);
  for (const size of [1, 4, -1, '2'])
    expect(commandSchema.safeParse({ type: 'teams', id: randomUUID(), size }).success).toBe(false);
  for (const flag of ['training', 'publicRoom', 'smokeTest'])
    expect(() => configureTeams({ ...room, [flag]: true }, 2)).toThrow('TEAMS_PRIVATE');
  expect(() => configureTeams(room, 2)).toThrow('TEAMS_TOO_MANY');
  expect(room.teamSize).toBe(3);
  expect(() => startMatch(room, now)).toThrow('TEAMS_INCOMPLETE');
  addBotToRoom(room, now);
  expect(() => configureTournament(room, 2)).toThrow('TOURNAMENT_HUMANS');
  expect(() => addBotToRoom(room, now)).toThrow('ROOM_FULL');
  configureTeams(room, 0);
  expect(room.players.every((p) => !p.team && p.ready === !!p.bot)).toBe(true);
  expect(compactFrame(snapshot(room, now))).not.toHaveProperty('blue');
});

it('balances humans separately from bots and only swaps a human on a host command', () => {
  const room = lobby(2, 2);
  for (let i = 0; i < 2; i++) addBotToRoom(room, now);
  const [host, friend] = room.players;
  const order = room.players.map((p) => p.id);
  shuffleTeams(room);
  expect(host.team).not.toBe(friend.team);
  const next = friend.team!;
  chooseTeam(room, host, next);
  expect(host.team).toBe(next);
  expect(friend.team).toBe(next);
  expect(side(room, next)).toHaveLength(2);
  const bot = room.players[2];
  expect(() => chooseTeam(room, bot, next)).toThrow('TEAM_FULL');
  for (const p of room.players) p.ready = true;
  swapTeams(room, host.id, bot.id);
  expect(bot.team).toBe(next);
  expect(host.team).not.toBe(next);
  expect(room.players.map((p) => p.id)).toEqual(order);
  expect(room.players.map((p) => p.ready)).toEqual([false, false, true, true]);
  const result = leg(room, now, [3, 1], [2, 0]);
  expect(result.finalists?.some((p) => p.matchXp)).toBe(false);
  returnTeamToLobby(room);
  expect(room.players.map((p) => p.ready)).toEqual([false, false, true, true]);
  expect(room.players.map((p) => p.score)).toEqual([0, 0, 0, 0]);
  expect(result.finalists?.reduce((n, p) => n + p.score, 0)).toBe(11);
});

it('credits the winning team even to its lowest scorer, and counts only real rivals', () => {
  const room = lobby(2);
  const result = leg(room, now, [4, 0], [2, 1]);
  expect(teamTotals(result.finalists!)).toEqual({ blue: 6, orange: 5 });
  const me = side(room, 'blue')[1];
  const entry = summarize(result, me.id)!;
  expect(entry).toMatchObject({ score: 1, teamScore: 6, team: 'blue', rank: 1, roundWins: 1 });
  expect(earnedRewards(result, me.id)).toContain('champion');
  expect(result.finalists!.find((p) => p.id === me.id)?.matchXp).toBe(matchXP(1, true));
  const log = new CompetitionLog();
  log.add(result, me.id, entry, [me.id]);
  const { rivals } = log.build([me.id], [], now + 20000);
  expect(rivals).toHaveLength(2);
  for (const r of rivals) expect(r).toMatchObject({ wins: 1, recent: [{ mine: 6, theirs: 5 }] });
  expect(entry.xp?.match).toBe(matchXP(1, true));
  result.players = [];
  expect(resultCardSvg(result, 'en')).toContain('Blue beat Orange 6–5');
  expect(
    podiumOrder(result.finalists!)
      .filter((p) => p.rank === 1)
      .map((p) => p.team),
  ).toEqual(['blue', 'blue']);
});

it.each([true, false])('awards all team cup champions and freezes both legs (draw %s)', (draw) => {
  const room = lobby(3);
  configureTournament(room, 2);
  const first = leg(room, now, [5, 4, 0], [3, 2, 1]);
  expect(() => shuffleTeams(room)).toThrow('TEAMS_PRIVATE');
  const final = leg(room, now + 20000, draw ? [3, 2, 1] : [5, 0, 0], draw ? [5, 4, 0] : [3, 2, 1]);
  const table = final.tournament!.standings;
  expect(leadingTeam(teamTotals(table))).toBe(draw ? null : 'blue');
  for (const p of table) expect(p.award).toBe(draw || p.team === 'blue' ? 50 : 15);
  expect(first.tournament?.completed).toBe(1);
  returnToLobby(room);
  expect(room.teamSize).toBe(3);
  expect(room.tournament).toBeUndefined();
});

it('keeps seats during reconnect, then cancels an unbalanced match without awards', () => {
  const room = lobby(2);
  configureTournament(room, 2);
  room.players.forEach((p) => {
    p.ready = true;
  });
  startMatch(room, now);
  const player = room.players[1],
    team = player.team;
  Object.assign(player, { connected: false, disconnectedAt: now });
  step(room, now + 1000, 0);
  restorePlayer(room, player, now + 2000);
  expect(player.team).toBe(team);
  expect(room.phase).toBe('vote');
  Object.assign(player, { connected: false, disconnectedAt: now + 3000 });
  step(room, now + 3000 + CONFIG.reconnectMs, 0);
  expect(room).toMatchObject({
    phase: 'cancelled',
    reason: 'TEAM_LEFT',
    tournament: { cancelled: true },
  });
  expect(room.finalists).toBeUndefined();
});

it.each(GAMES)('%s keeps the 3v3 wire overhead within 25 bytes, even on the last round', (game) => {
  const room = lobby(3, 1);
  while (room.players.length < 6) addBotToRoom(room, now);
  room.players[0].ready = true;
  room.playlist = Array(CONFIG.maxRounds).fill(game);
  startMatch(room, now);
  for (let i = 0; i < CONFIG.maxRounds; ++i) {
    const t = room.phaseStartedAt + 10000;
    closeVote(room, t - 2000);
    beginRound(room, t);
    const state = snapshot(room, t);
    const wire = JSON.stringify(compactFrame(state));
    const solo = JSON.stringify(compactFrame({ ...state, teamSize: undefined }));
    expect(wire.length - solo.length).toBeLessThanOrEqual(25);
    expect(wire).not.toContain('"team":');
    expect(expandFrame(JSON.parse(wire))).toStrictEqual(JSON.parse(JSON.stringify(state)));
    finishRound(room, t + 1000);
    step(room, room.endsAt, 0);
  }
  expect(room.finalists).toHaveLength(6);
  expect(room.history.every((r) => r.standings.every((p) => p.team))).toBe(true);
});
