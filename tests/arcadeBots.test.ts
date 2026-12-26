import { describe, expect, it } from 'vitest';
import { ARCADE_GAMES, type ArcadeGame, type BotDifficulty } from '../packages/shared/src/index';
import {
  addBotToRoom,
  beginRound,
  beginVote,
  closeVote,
  createRoom,
  startMatch,
  step,
} from '../apps/server/src/engine';

const start = 10000;
function practice(game: ArcadeGame, seed: number, level: BotDifficulty = 'easy', rule: 0 | 1 = 0) {
  const room = createRoom('BOT123', 'host', 'Host', 'classic', 0, true);
  const bots = [addBotToRoom(room, 0, 'en', level), addBotToRoom(room, 0, 'en', level)];
  room.playlist = [game];
  startMatch(room, 0);
  room.seed = seed;
  closeVote(room, 8000);
  room.vote!.selected = rule;
  beginRound(room, start);
  return { room, bots };
}

function simulate(
  game: ArcadeGame,
  seed: number,
  level: BotDifficulty,
  rule: 0 | 1,
  seconds: number,
) {
  const { room, bots } = practice(game, seed, level, rule);
  const paths = ['', ''];
  let peak = 0;
  for (let i = 1; i <= 30 * seconds && room.phase === 'playing'; i++) {
    step(room, start + Math.round((i * 1000) / 30), 1 / 30);
    bots.forEach((p, k) => {
      peak = Math.max(peak, Math.hypot(p.input.x, p.input.y));
      if (i % 15 === 0) paths[k] += `/${Math.round(p.x * 2)},${Math.round(p.y * 2)}`;
    });
  }
  return { bots, paths, peak };
}

describe('arcade opponents', () => {
  it.each(ARCADE_GAMES)(
    '%s varies routes across matches even with identical arena rules',
    (game) => {
      // Quantize to half a tile to ignore tiny steering differences.
      const first = simulate(game, 13573, 'easy', 0, 4);
      expect(simulate(game, 13573, 'easy', 0, 4).paths).toEqual(first.paths);
      const paths = new Set(first.paths);
      for (let i = 2; i <= 6; i++) {
        const result = simulate(game, i * 13573, 'easy', 0, 4);
        result.paths.forEach((path) => paths.add(path));
        expect(result.peak).toBeLessThanOrEqual(0.581);
      }
      expect(paths.size).toBeGreaterThan(6);
    },
  );

  it('lets beginners miss laser openings while experienced bots last longer', () => {
    const survival = (level: BotDifficulty) =>
      Array.from({ length: 8 }, (_, i) =>
        simulate('laser', (i + 1) * 13573, level, i % 2 === 0 ? 0 : 1, 30).bots.map((bot) =>
          bot.eliminatedAt === null ? 30000 : bot.eliminatedAt - start,
        ),
      ).flat();
    const easy = survival('easy');
    expect(easy.some((t) => t < 15000)).toBe(true);
    expect(easy.some((t) => t > 18000)).toBe(true);
    expect(survival('hard').reduce((a, b) => a + b)).toBeGreaterThan(easy.reduce((a, b) => a + b));
  });

  it('telegraphs theft and cannot retarget a dash when the rival sidesteps', () => {
    let attempts = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const {
        room,
        bots: [bot],
      } = practice('coins', seed, 'medium');
      const host = room.players[0];
      Object.assign(host, { x: bot.x + 1.7, y: bot.y, roundValue: 2 });
      // Initial choice, then a change in the rival's direction before the next decision.
      step(room, start + 900, 1 / 30);
      expect(bot.dashUntil).toBe(0);
      host.x = bot.x - 1.7;
      step(room, start + 1130, 1 / 30);
      if (bot.dashUntil > 0) {
        expect(bot.dashX).toBeGreaterThan(0.9);
        attempts++;
      }
    }
    expect(attempts).toBeGreaterThan(0);
  });

  it('clears a pending steal between rounds even for the same bot and game', () => {
    const {
      room,
      bots: [bot],
    } = practice('coins', 3, 'medium');
    Object.assign(room.players[0], { x: bot.x + 1.6, y: bot.y, roundValue: 2 });
    step(room, start + 900, 1 / 30);
    const before = bot.lastSeq;
    beginVote(room, start + 1000);
    closeVote(room, start + 9000);
    beginRound(room, start + 10200);
    step(room, start + 10300, 1 / 30);
    expect(bot.lastSeq).toBe(before);
    expect(bot.dashUntil).toBe(0);
    step(room, start + 11100, 1 / 30);
    expect(bot.lastSeq).toBeGreaterThan(before);
    expect(bot.dashUntil).toBe(0);
  });

  it.each([0, 1] as const)(
    'keeps a viable route over both moving bridges under rule %i',
    (rule) => {
      const { bots } = simulate('racing', 13573, 'medium', rule, 40);
      for (const bot of bots) {
        expect(bot.roundValue).toBe(9);
        expect(bot.finishedAt).not.toBeNull();
      }
    },
  );
});
