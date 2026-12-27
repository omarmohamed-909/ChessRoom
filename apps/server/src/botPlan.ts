import { CONFIG, seeded, type Player, type Room } from '../../../packages/shared/src/index.js';

export type BotLevel = { reactionMs: number; thinkMs: number; drift: number; awareness: number };

// A private random stream for each seat. Decisions never depend on the order
// other players are updated, and a new round gives everyone fresh habits.
export function botHabits(room: Room, bot: Player, level: BotLevel) {
  const roll = seeded(
    room.seed ^ Math.imul(bot.color + 1, 7919) ^ Math.imul(room.round + 1, 65537),
  );
  return {
    round: room.vote,
    roll,
    risk: roll(),
    side: roll() < 0.5 ? -1 : 1,
    lag: level.reactionMs * (0.46 + roll() * 0.45),
  };
}

// Holding a direction uses the same input TTL as a human's thumbstick.
export function decisionInterval(level: BotLevel, roll: () => number) {
  return Math.min(CONFIG.inputTtl - 30, level.thinkMs * (0.82 + roll() * 0.54));
}
