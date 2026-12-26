import {
  BRIDGE_HALF_WIDTH,
  COIN_SLOTS,
  CONFIG,
  ICE_RADIUS,
  RACE_GATES,
  icePad,
  laserField,
  meteorField,
  raceBridge,
  raceSaw,
  seeded,
  type Player,
  type Point,
  type Room,
} from '../../../packages/shared/src/index.js';

type Level = { reactionMs: number; thinkMs: number; drift: number; awareness: number };
type Dash = (room: Room, player: Player, now: number) => void;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

// One private controller per seat. A fresh round changes its habits. Decisions and
// aim errors last several ticks, so the player sees a turn, not frame-by-frame noise.
function newPlan(room: Room, bot: Player, level: Level) {
  const roll = seeded(
    room.seed ^ Math.imul(bot.color + 1, 7919) ^ Math.imul(room.round + 1, 65537),
  );
  return {
    round: room.vote,
    roll,
    risk: roll(),
    side: roll() < 0.5 ? -1 : 1,
    lag: level.reactionMs * (0.46 + roll() * 0.45),
    next: room.phaseStartedAt + level.reactionMs * (0.78 + roll() * 0.72),
    until: 0,
    offset: { x: 0, y: 0 },
    speed: 1,
    beam: 0,
    opening: 0,
    lane: 0,
    goal: undefined as Point | undefined,
    steal: false,
  };
}
type Plan = ReturnType<typeof newPlan>;
const plans = new WeakMap<Player, Plan>();

function laser(bot: Player, plan: Plan, level: Level, seen: number, rule: number) {
  const beams = laserField(seen, rule);
  // Finish the current crossing before turning towards a second warning.
  const beam =
    beams.find((b) => !b.warning && Math.abs((b.vertical ? bot.x : bot.y) - b.pos) < 1.45) ??
    beams.at(-1);
  if (!beam) return;
  const { vertical, gap } = beam;
  const key = vertical ? gap : -gap;
  if (plan.beam !== key) {
    plan.beam = key;
    const rushed = plan.roll() < 0.18 * level.drift;
    const margin = rushed ? 1.65 : 0.32 + level.drift * 0.56;
    plan.opening = gap + (plan.roll() * 2 - 1) * margin;
    plan.lane = (vertical ? 6 : 4) + plan.side * (0.4 + plan.roll() * 1.75);
  }
  const along = vertical ? bot.x : bot.y;
  const across = vertical ? bot.y : bot.x;
  const lane = Math.abs(across - plan.opening) > 0.8 ? along : plan.lane;
  return vertical ? { x: lane, y: plan.opening } : { x: plan.opening, y: lane };
}

function meteors(
  bot: Player,
  plan: Plan,
  level: Level,
  seen: number,
  rule: number,
  seed: number,
  rethink: boolean,
) {
  const rocks = meteorField(seen, rule, seed);
  // Some players leave a wide margin, others cut close to a warning ring.
  let danger,
    closest = 0.1 + 0.45 * level.awareness - plan.risk * 0.32;
  for (const rock of rocks) {
    const clearance = distance(bot, rock) - rock.radius;
    if (clearance < closest) {
      danger = rock;
      closest = clearance;
    }
  }
  if (danger) {
    // Sidestep a warning. A beginner often fixates on the nearest impact.
    const away = Math.atan2(bot.y - danger.y, bot.x - danger.x) + plan.offset.x * level.drift;
    let best = -Infinity;
    for (const turn of [0, 1.1, -1.1]) {
      const angle = away + turn;
      const goal = {
        x: clamp(bot.x + 1.65 * Math.cos(angle), 0.4, 11.6),
        y: clamp(bot.y + 1.65 * Math.sin(angle), 0.4, 7.6),
      };
      let clearance = distance(danger, goal) - danger.radius;
      if (level.awareness > 0.2 && plan.offset.y < level.awareness) {
        for (const rock of rocks)
          clearance = Math.min(clearance, distance(rock, goal) - rock.radius);
      }
      const score = clearance - Math.abs(turn) * 0.12 + plan.offset.y * turn * 0.32;
      if (score > best) {
        best = score;
        plan.goal = goal;
      }
    }
  } else if (rethink) {
    // Move between warnings instead of always camping the safest corner.
    plan.goal =
      plan.roll() < 0.36 + plan.risk * 0.38
        ? { x: 6 + plan.offset.x * 4.2, y: 4 + plan.offset.y * 2.8 }
        : undefined;
  }
  return plan.goal;
}

function race(bot: Player, plan: Plan, level: Level, seen: number, rule: number) {
  const stage = bot.roundValue % 3;
  if (stage === 2) return { x: 11.65, y: bot.y };
  const gate = RACE_GATES[stage];
  const edge = gate - BRIDGE_HALF_WIDTH;
  if (bot.x >= edge) return { x: gate + 1.5, y: bot.y }; // ride the platform
  const bridge = raceBridge(seen, rule, stage);
  const aim = bridge.y + (plan.side * 0.28 + plan.offset.y * 0.52) * level.drift;
  const ready = Math.abs(bot.y - aim) < bridge.half * (0.52 + plan.risk * 0.42);
  if (stage === 1 && bot.x < 6.4) {
    const dy = bot.y - raceSaw(seen);
    if (Math.abs(dy) < 0.86) {
      const side = Math.abs(dy) < 0.25 ? plan.side : Math.sign(dy);
      return { x: 6.85, y: bot.y + side * 1.45 };
    }
  }
  return { x: ready ? edge + 0.9 : edge - 0.36, y: aim };
}

function skate(
  room: Room,
  bot: Player,
  plan: Plan,
  level: Level,
  seen: number,
  rule: number,
  rethink: boolean,
) {
  const pad = icePad(seen, rule);
  // Occasionally shoulder a nearby rival instead of occupying the centre.
  // Keep the chosen line for a short glide, even if the other player turns.
  if (rethink) {
    plan.goal = undefined;
    if (distance(bot, pad) < ICE_RADIUS && plan.roll() < plan.risk * 0.64) {
      const rival = room.players.find(
        (p) =>
          p !== bot &&
          p.playing &&
          p.eligible &&
          p.alive &&
          distance(p, pad) < ICE_RADIUS &&
          distance(p, bot) < 1.55,
      );
      if (rival) {
        plan.goal = { x: rival.x, y: rival.y };
        plan.until -= 300;
      }
    }
  }
  if (plan.goal) return plan.goal;
  const brake = 0.1 + 0.24 * level.awareness;
  const spread = ICE_RADIUS * (0.22 + level.drift * 0.68);
  return {
    x: pad.x + plan.offset.x * spread - (bot.push?.x ?? 0) * brake,
    y: pad.y + plan.offset.y * spread - (bot.push?.y ?? 0) * brake,
  };
}

function pickLoot(room: Room, bot: Player, plan: Plan, level: Level, now: number) {
  const { roll, risk } = plan;
  plan.goal = undefined;
  plan.steal = false;
  // Aim at a rival's last seen position, then commit. A sidestep can foil the steal.
  if (
    now >= bot.dashReadyAt &&
    now >= bot.trapUntil &&
    roll() < 0.17 + risk * 0.55 + level.awareness * 0.21
  ) {
    const rivals = room.players.filter(
      (p) =>
        p !== bot &&
        p.alive &&
        p.eligible &&
        p.playing &&
        p.roundValue > 0 &&
        distance(bot, p) < 2.45,
    );
    if (rivals.length) {
      const target = rivals[Math.floor(roll() * rivals.length)];
      plan.goal = {
        x: target.x + plan.offset.x * level.drift * 0.54,
        y: target.y + plan.offset.y * level.drift * 0.54,
      };
      plan.steal = true;
      return;
    }
  }
  let best = Infinity;
  for (const [i, slot] of COIN_SLOTS.entries()) {
    if (!(room.coins! & (1 << i))) continue;
    const d = distance(bot, slot);
    const contested = room.players.some(
      (p) => p !== bot && p.alive && p.playing && p.eligible && distance(slot, p) < d,
    );
    const score = d + (contested ? (1 - risk) * 1.75 : 0) + roll() * level.drift * 3.4;
    if (score < best) {
      best = score;
      plan.goal = {
        x: slot.x + plan.offset.x * 0.36 * level.drift,
        y: slot.y + plan.offset.y * 0.36 * level.drift,
      };
    }
  }
  if (!plan.goal) plan.goal = { x: 6 + plan.offset.x * 4, y: 4 + plan.offset.y * 2 };
}

export function planArcadeMove(
  room: Room,
  bot: Player,
  now: number,
  level: Level,
  dash: Dash,
): Point | undefined {
  let plan = plans.get(bot);
  if (!plan || plan.round !== room.vote) {
    plan = newPlan(room, bot, level);
    plans.set(bot, plan);
  }
  if (now < plan.next || (room.game === 'racing' && now < bot.trapUntil)) return;
  const { roll } = plan;
  plan.next = now + Math.min(CONFIG.inputTtl - 30, level.thinkMs * (0.82 + roll() * 0.54));
  const rethink = now >= plan.until;
  if (rethink) {
    plan.until = now + 420 + level.drift * 360 + roll() * 640;
    plan.offset = { x: roll() * 2 - 1, y: roll() * 2 - 1 };
    plan.speed = 1 - level.drift * roll() * 0.38;
  }
  const rule = room.vote!.selected;
  // Continuous motion is easier to track than a new warning. On a retry
  // the bot pays closer attention to the obstacle it just missed.
  const retry = room.game === 'racing' && bot.feedback?.kind === 'lava';
  const tracking = room.game === 'ice' || room.game === 'racing';
  const delay = plan.lag * (retry ? 0.4 : tracking ? 0.74 : 1);
  const seen = Math.max(0, now - room.phaseStartedAt - delay);
  let goal: Point | undefined,
    rush = false;
  switch (room.game) {
    case 'laser':
      goal = laser(bot, plan, level, seen, rule);
      break;
    case 'meteors':
      goal = meteors(bot, plan, level, seen, rule, room.stormSeed!, rethink);
      break;
    case 'racing':
      goal = race(bot, plan, level, seen, rule);
      rush = bot.roundValue % 3 === 2 && bot.x < 10.6 && roll() < plan.risk * 0.45;
      break;
    case 'ice':
      goal = skate(room, bot, plan, level, seen, rule, rethink);
      break;
    case 'coins':
      if (rethink) pickLoot(room, bot, plan, level, now);
      else if (plan.steal) {
        rush = now >= bot.trapUntil;
        plan.steal = false;
      } else if (plan.goal && distance(bot, plan.goal) < 0.48) {
        plan.until = Math.min(plan.until, now + plan.lag * 0.52);
      }
      goal = plan.goal;
      break;
  }
  if (!goal) return { x: 0, y: 0 };
  const dist = distance(goal, bot);
  if (dist < 0.1) return { x: 0, y: 0 };
  const dx = goal.x - bot.x,
    dy = goal.y - bot.y;
  if (rush && now >= bot.dashReadyAt) {
    bot.faceX = dx;
    bot.faceY = dy;
    dash(room, bot, now);
  }
  const speed = room.game === 'laser' || room.game === 'ice' ? 0.5 + plan.speed * 0.5 : plan.speed;
  const scale = speed / Math.max(dist, 0.45);
  return { x: dx * scale, y: dy * scale };
}
