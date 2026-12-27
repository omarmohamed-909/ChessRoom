import { expect, it } from 'vitest';
import { COIN_SLOTS, makePlayer, type GameKind } from '../packages/shared/src/index';
import {
  beginRound,
  closeVote,
  createRoom,
  dash,
  startMatch,
  step,
} from '../apps/server/src/engine';
import { stepBots } from '../apps/server/src/bots';

const start = 10000;
function match(game: GameKind, teams = true) {
  const room = createRoom('TEAMSX', 'p0', 'Host', 'classic', 0);
  room.playlist = [game];
  if (teams) room.teamSize = 2;
  for (let i = 1; i < 4; i++)
    room.players.push(makePlayer('p' + i, 'Player ' + i, i, 'classic', 0));
  room.players.forEach((p, i) => {
    if (teams) p.team = i < 2 ? 'blue' : 'orange';
    p.ready = true;
  });
  startMatch(room, 0);
  room.seed = 139;
  closeVote(room, 8000);
  room.vote!.selected = 0;
  beginRound(room, start);
  return room;
}

it.each(['push', 'ice', 'bomb'] as const)(
  '%s filters friendly Jolt contacts before impulses even when rooms reuse the solver',
  (game) => {
    for (const teams of [true, false, true]) {
      const room = match(game, teams);
      const [a, b, c, d] = room.players;
      if (room.bomb) room.bomb.holder = a.color;
      Object.assign(a, { x: 5, y: 4, faceX: 1, faceY: 0 });
      Object.assign(b, { x: 6.3, y: 4 });
      Object.assign(c, { x: 8, y: 5 });
      Object.assign(d, { x: 8, y: 3 });
      dash(room, a, start);
      for (let i = 1; i <= 4; i++) step(room, start + i * 33, 1 / 30);
      if (teams) {
        expect(b.x).toBeCloseTo(6.3);
        expect(b.push?.x).toBe(0);
        expect(a.x).toBeGreaterThan(b.x);
        expect(a.dashUntil).toBeGreaterThan(start + 132);
      } else {
        expect(b.push!.x).toBeGreaterThan(1);
      }
      if (room.bomb) expect(room.bomb.holder).toBe(teams ? a.color : b.color);
    }
  },
);

it('passes to the opposing player in a pile-up and stops at the last team without re-dealing', () => {
  const room = match('bomb');
  const [holder, teammate, enemy, other] = room.players;
  room.bomb!.holder = holder.color;
  Object.assign(holder, { x: 6, y: 4 });
  Object.assign(teammate, { x: 6.8, y: 4 });
  Object.assign(enemy, { x: 5.2, y: 4 });
  other.alive = false;
  other.eliminatedAt = start;
  step(room, start + 33, 1 / 30);
  expect(room.bomb!.holder).toBe(enemy.color);
  expect(holder.roundValue).toBe(1);
  const end = room.endsAt;
  step(room, end, 1 / 30);
  expect(room.phase).toBe('roundResults');
  expect(room.bomb).toMatchObject({ holder: -1, blastColor: enemy.color, blastAt: end });
  expect(room.players.filter((p) => p.alive)).toEqual([holder, teammate]);
});

it('a Coin Heist dash saves its single theft for a rival even when touching a teammate first', () => {
  const room = match('coins');
  const [thief, ally, target] = room.players;
  // Stay clear of the coin at (7.5, 4) so only the theft affects balances.
  Object.assign(thief, { x: 6, y: 3, faceX: 1, faceY: 0 });
  Object.assign(ally, { x: 6.3, y: 3, roundValue: 3 });
  Object.assign(target, { x: 7.7, y: 3, roundValue: 3 });
  dash(room, thief, start);
  step(room, start + 33, 1 / 30);
  expect(ally.roundValue).toBe(3);
  expect(ally.trapUntil).toBe(0);
  for (let i = 2; i <= 4; i++) step(room, start + i * 33, 1 / 30);
  expect([thief.roundValue, ally.roundValue, target.roundValue]).toEqual([1, 3, 2]);
  expect(target.feedback?.kind).toBe('robbed');
});

it.each(['laser', 'meteors'] as const)('%s ends when only teammates remain', (game) => {
  const room = match(game);
  step(room, start + 33, 1 / 30);
  expect(room.phase).toBe('playing');
  room.players[2].alive = room.players[3].alive = false;
  step(room, start + 66, 1 / 30);
  expect(room.phase).toBe('roundResults');
});

it.each(['bomb', 'push'] as const)('%s bots target opponents beyond a closer ally', (game) => {
  const room = match(game);
  const [bot, ally, enemy, other] = room.players;
  Object.assign(bot, { bot: true, botDifficulty: 'hard', x: 6, y: 4 });
  Object.assign(ally, { x: 5, y: 4 });
  Object.assign(enemy, { x: 8.8, y: 4 });
  Object.assign(other, { x: 9.3, y: 4 });
  if (room.bomb) room.bomb.holder = bot.color;
  stepBots(room, start + 500, dash);
  expect(bot.input.x).toBeGreaterThan(0.8);
  if (room.bomb) {
    // The ally now holds the bomb. The bot cuts off an opponent's escape
    // towards the left instead of fleeing from its own teammate.
    room.bomb.holder = ally.color;
    enemy.x = 3;
    other.x = 2;
    stepBots(room, start + 635, dash);
    expect(bot.input.x).toBeLessThan(-0.8);
    expect(bot.dashUntil).toBe(0);
  }
});

it.each(['coins', 'batteries'] as const)(
  '%s bots leave a nearby pickup to a closer ally',
  (game) => {
    const room = match(game);
    const [bot, ally, enemy, other] = room.players;
    Object.assign(bot, { bot: true, botDifficulty: 'hard', x: 2.55, y: 1.2 });
    Object.assign(ally, { x: 1.5, y: 1.2, roundValue: 2 });
    enemy.x = other.x = 10;
    if (game === 'coins') room.coins = 3;
    else
      room.batteries = COIN_SLOTS.slice(0, 2).map((slot, id) => ({
        ...slot,
        id,
        value: 1,
        active: true,
        respawnAt: 0,
      }));
    stepBots(room, start + 500, dash);
    expect(bot.input.x).toBeGreaterThan(0.8);
    stepBots(room, start + 650, dash);
    expect(bot.dashUntil).toBe(0);
  },
);
