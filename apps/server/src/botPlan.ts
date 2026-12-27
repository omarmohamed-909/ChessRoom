import {
  CONFIG,
  sameTeam,
  seeded,
  type Player,
  type Point,
  type Room,
} from '../../../packages/shared/src/index.js';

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

// Consider teammates and rivals in the same scan, only when picking a new goal.
// Break near ties by seat so two bots starting together can split up.
export function pickupRace(room: Room, bot: Player, goal: Point, distance: number, margin: number) {
  let contested = false;
  for (const p of room.players) {
    if (p === bot || !p.playing || !p.eligible || !p.alive) continue;
    if (room.game === 'batteries' && p.carried.length >= 3) continue;
    const d = Math.hypot(goal.x - p.x, goal.y - p.y);
    if (sameTeam(bot, p)) {
      if (p.connected && d < 2.8 && d < distance + (p.color < bot.color ? 0.15 : -0.15))
        return 'teammate';
    } else if (d + margin < distance) {
      if (!room.teamSize) return 'rival';
      contested = true;
    }
  }
  return contested ? 'rival' : undefined;
}
