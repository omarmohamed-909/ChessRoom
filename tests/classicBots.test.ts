import { describe, expect, it } from 'vitest';
import {
  CLASSIC_GAMES,
  CONFIG,
  compactFrame,
  expandFrame,
  snapshot,
  type BotDifficulty,
} from '../packages/shared/src/index';
import {
  addBotToRoom,
  beginRound,
  beginVote,
  closeVote,
  createRoom,
  dash,
  startMatch,
  step,
} from '../apps/server/src/engine';
import { stepBots } from '../apps/server/src/bots';

type Game = (typeof CLASSIC_GAMES)[number];
const start = 10000;
function play(game: Game, seed = 123, difficulty: BotDifficulty = 'medium', seats = 1) {
  const room = createRoom('BOT123', 'human', 'Host', 'classic', 0);
  room.players[0].ready = true;
  const bots = Array.from({ length: seats }, () => addBotToRoom(room, 0, 'en', difficulty));
  room.playlist = [game];
  startMatch(room, 0);
  room.seed = seed;
  closeVote(room, 8000);
  room.vote!.selected = 0;
  beginRound(room, start);
  return { room, bots, bot: bots[0], host: room.players[0] };
}

describe('classic bot perception and timing', () => {
  it.each(CLASSIC_GAMES)(
    '%s varies openings, stays within normal inputs and sends no planning state',
    (game) => {
      const starts = new Set<number>();
      for (let seed = 1; seed <= 3; seed++) {
        const { room, bots } = play(game, seed, 'easy', 5);
        const moved = new Set<number>();
        let peak = 0;
        for (let frame = 1; frame <= 105 && room.phase === 'playing'; frame++) {
          step(room, start + Math.round((frame * 1000) / 30), 1 / 30);
          for (const b of bots) {
            const speed = Math.hypot(b.input.x, b.input.y);
            peak = Math.max(peak, speed);
            if (speed > 0 && !moved.has(b.color)) {
              moved.add(b.color);
              starts.add(frame);
            }
          }
        }
        expect(peak).toBeLessThanOrEqual(0.581);
        const view = snapshot(room, start + 3500, 'human');
        expect(expandFrame(JSON.parse(JSON.stringify(compactFrame(view))))).toEqual(view);
      }
      expect(starts.size).toBeGreaterThan(2);
    },
  );

  it('cannot distinguish invisible tile schedules or use their array order to choose a route', () => {
    const route = (reverse: boolean) => {
      const { room, bot } = play('tiles');
      if (reverse) room.tiles.reverse();
      room.tiles.forEach((t, i) => {
        t.fallsAt = start + 7000 + i * 100;
      });
      const path = [];
      for (let i = 1; i <= 90; i++) {
        step(room, start + Math.round((i * 1000) / 30), 1 / 30);
        if (i % 10 === 0) path.push([bot.x, bot.y]);
      }
      return path;
    };
    expect(route(false)).toEqual(route(true));
  });

  it('does not camp a pickup based on a hidden respawn timer', () => {
    const route = (first: number) => {
      const { room, bot } = play('batteries', 101, 'hard');
      room.batteries.forEach((b, i) => {
        b.active = false;
        b.respawnAt = start + (i === first ? 4000 : 8000);
      });
      const path = [];
      for (let tick = 1; tick <= 70; tick++) {
        step(room, start + tick * 40, 0.04);
        if (tick % 10 === 0) path.push([bot.x, bot.y]);
      }
      return path;
    };
    expect(route(0)).toEqual(route(5));
  });

  it.each(['easy', 'medium', 'hard'] as const)(
    '%s cannot retrieve a missed door clue or read it again after rejection',
    (level) => {
      const attempt = (answer: number) => {
        const { room, bot } = play('doors', 42, level);
        const hidden = room.doors[0];
        hidden.target = hidden.symbols[answer];
        const first = start + CONFIG.doorClueMs + 500;
        stepBots(room, first, dash);
        const input = { ...bot.input };
        bot.feedback = { kind: 'wrongDoor', at: first + 100, value: 0 };
        stepBots(room, first + 3900, dash);
        return [input, bot.input];
      };
      expect(attempt(0)).toEqual(attempt(1));
      expect(attempt(0)).toEqual(attempt(2));
    },
  );

  it.each(['bomb', 'push'] as const)(
    '%s commits to a direction before dashing and can be dodged',
    (game) => {
      let attempts = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const { room, bot, host } = play(game, seed);
        if (room.bomb) room.bomb.holder = bot.color;
        Object.assign(bot, { x: 6, y: 4 });
        Object.assign(host, { x: 7.35, y: 4 });
        stepBots(room, start + 700, dash);
        expect(bot.dashUntil).toBe(0);
        expect(bot.input.x).toBeGreaterThan(0);
        host.x = 4.65;
        stepBots(room, start + 910, dash);
        if (bot.dashUntil > 0) {
          attempts++;
          expect(bot.dashX).toBeGreaterThan(0.9);
        }
      }
      expect(attempts).toBeGreaterThan(0);
    },
  );

  it('cancels a planned charge when the bomb passes to someone else', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { room, bot, host } = play('bomb', seed);
      room.bomb!.holder = bot.color;
      Object.assign(bot, { x: 6, y: 4 });
      Object.assign(host, { x: 7.35, y: 4 });
      stepBots(room, start + 700, dash);
      room.bomb!.holder = host.color;
      stepBots(room, start + 910, dash);
      expect(bot.dashUntil).toBe(0);
    }
  });

  it('forgets the previous route on a repeated round', () => {
    const { room, bot } = play('batteries', 88);
    stepBots(room, start + 1100, dash);
    const seq = bot.lastSeq;
    beginVote(room, start + 2000);
    closeVote(room, start + 10000);
    beginRound(room, start + 11200);
    stepBots(room, start + 11300, dash);
    expect(bot.lastSeq).toBe(seq);
    expect(bot.dashUntil).toBe(0);
    stepBots(room, start + 12200, dash);
    expect(bot.lastSeq).toBeGreaterThan(seq);
  });
});
