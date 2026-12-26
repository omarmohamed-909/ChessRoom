import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CompetitionLog, finalStandings, standing } from '../apps/server/src/competition';
import { createRoom, startMatch } from '../apps/server/src/engine';
import { summarize } from '../apps/server/src/history';
import {
  makePlayer,
  snapshot,
  TIERS,
  XP,
  type GameKind,
  type Snapshot,
} from '../packages/shared/src/index';

const day = 86_400_000;
const now = day * 20000;
function match(at: number, mine = 5, theirs = 3, games: GameKind[] = ['push']) {
  const room = createRoom('CREW22', 'me', 'Ali', 'orbit', at);
  room.players.push(makePlayer('guest-id', 'Nour', 1, 'ember', at));
  for (const p of room.players) p.ready = true;
  startMatch(room, at);
  room.phase = 'finished';
  room.players[0].score = mine;
  room.players[1].score = theirs;
  room.history = games.map((game) => ({
    game,
    rule: 0,
    vote: { counts: [2, 0], selected: 0, tied: false, minority: [] },
    standings: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      rank: p.score === Math.max(mine, theirs) ? 1 : 2,
      value: 1,
      points: p.score,
    })),
  }));
  room.finalists = finalStandings(room);
  return snapshot(room, at);
}

function record(results: Snapshot[], at = now + 1800) {
  const log = new CompetitionLog();
  const entries = results.map((result) => {
    const entry = summarize(result, 'me')!;
    log.add(result, 'me', entry, ['me']);
    return entry;
  });
  return { entries, stats: log.build(['me'], [], at) };
}

describe('competition', () => {
  it.each(TIERS)('advances at exactly the $id boundary', ({ id, level }) => {
    const xp = (level - 1) * XP.perLevel;
    expect(standing(xp)).toEqual({ xp, tier: id, level });
    if (xp > 0) expect(standing(xp - 1).tier).not.toBe(id);
    expect(standing(xp + 99).level).toBe(level);
  });
  it('pays each goal on the crossing match, independent of save order, and keeps earlier XP across the UTC boundary', () => {
    const a = match(now + 1),
      b = match(now + 2, 5, 3, ['push', 'bomb', 'zone']),
      c = match(now + 3);
    const { entries, stats } = record([b, c, a]);
    expect(entries.map((e) => e.xp)).toEqual([
      { match: 50, bonus: 40 },
      { match: 40, bonus: 0 },
      { match: 40, bonus: 10 },
    ]);
    expect(stats).toMatchObject({
      xp: 180,
      level: 2,
      tier: 'bronze',
      matches: 3,
      resetAt: now + day,
    });
    expect(stats.daily.every((m) => m.progress === m.target)).toBe(true);
    const next = record([a, b, c], now + day).stats;
    expect(next.xp).toBe(180);
    expect(next.daily.every((m) => m.progress === 0)).toBe(true);
    expect(next.daily.map((m) => m.goal)).toEqual(['matches', 'wins', 'rounds']);
    const after = record(
      [a, b, c, match(now + day, 5, 3, ['zone', 'tiles', 'push', 'bomb', 'doors'])],
      now + day + 1,
    );
    expect(after.stats).toMatchObject({ xp: 290, level: 3, tier: 'silver' });
    expect(after.entries[3].xp).toEqual({ match: 60, bonus: 50 });
  });
  it('keeps ties and score history from my perspective and never mixes nicknames, public foes or spectators', () => {
    const draw = match(now + 4, 4, 4);
    draw.players[1].name = 'Noor';
    draw.players.push({ ...draw.players[0], id: randomUUID(), playing: false });
    const other = match(now + 3);
    other.players[1].id = 'unrelated';
    other.players[1].name = 'Noor';
    const quick = match(now + 5);
    quick.publicRoom = true;
    const { stats } = record([match(now + 2, 1, 5), draw, match(now + 1), other, quick]);
    expect(stats.matches).toBe(5);
    expect(stats.rivals).toHaveLength(2);
    expect(stats.rivals[0]).toMatchObject({
      name: 'Noor',
      wins: 1,
      draws: 1,
      losses: 1,
      recent: [
        { mine: 4, theirs: 4 },
        { mine: 1, theirs: 5 },
        { mine: 5, theirs: 3 },
      ],
    });
    expect(draw.finalists?.map((p) => p.matchXp)).toEqual([40, 40]);
    expect(JSON.stringify(stats)).not.toContain('guest-id');
  });
  it('omits abandoned games, bots, test rooms and forfeited seats from competition', () => {
    const games = Array.from({ length: 6 }, () => match(now));
    games[0].training = true;
    games[1].smokeTest = true;
    games[2].players[1].bot = true;
    games[3].phase = 'cancelled';
    games[4].players[0].eligible = false;
    games[5].players[1].eligible = false;
    expect(record(games).stats).toMatchObject({ xp: 0, matches: 0, rivals: [] });
  });
  it('bounds the payload while retaining lifetime results', () => {
    const list = Array.from({ length: 30 }, (_, i) => {
      const result = match(now + i);
      if (i < 20) result.players[1].id = 'other' + i;
      return result;
    });
    const { stats } = record(list);
    expect(stats.matches).toBe(30);
    expect(stats.rivals).toHaveLength(12);
    expect(stats.rivals[0].recent).toHaveLength(5);
    expect(stats.rivals[0].wins).toBe(10);
  });
});
