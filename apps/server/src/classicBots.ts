import {
  BATTERY_TRAPS,
  CONFIG,
  pushRadius,
  sameTeam,
  seeded,
  trapPhase,
  type Player,
  type Point,
  type Room,
  type Tile,
} from '../../../packages/shared/src/index.js';
import { botHabits, decisionInterval, pickupRace, type BotLevel } from './botPlan.js';

type Level = BotLevel & { tileNoise: number };
type Plan = ReturnType<typeof makePlan>;
const plans = new WeakMap<Player, Plan>();
const styles = ['reckless', 'cautious', 'greedy', 'distracted', 'focused'] as const;
const lanes = [-1, 1, 0, -0.5, 0.5];

function makePlan(room: Room, bot: Player, level: Level) {
  const habits = botHabits(room, bot, level);
  const bots = room.players.filter((p) => p.bot && p.playing && p.eligible);
  const offset = Math.floor(seeded(room.seed)() * styles.length);
  const lane = lanes[bots.indexOf(bot)] ?? 0;
  return {
    ...habits,
    style: styles[(offset + bot.color) % styles.length],
    crowded: bots.filter((p) => p.botDifficulty === 'easy').length >= 3,
    lane: (offset % 2 === 0 ? lane : -lane) + (habits.risk - 0.5) * 0.16,
    next: room.phaseStartedAt + level.reactionMs * (0.74 + 0.42 * habits.roll()),
    until: 0,
    goal: undefined as Point | undefined,
    tile: undefined as Tile | undefined,
    carried: 0,
    rival: -1,
    holder: -1,
    rush: false,
  };
}

// Reconsider steering more frequently than strategy. Reuse ordinary inputs
// between decisions, even while the bot is stopped to read a clue.
export function classicDecision(room: Room, bot: Player, level: Level, now: number) {
  let plan = plans.get(bot);
  if (!plan || plan.round !== room.vote) {
    plan = makePlan(room, bot, level);
    plans.set(bot, plan);
  }
  if (now < plan.next) return;
  plan.next = now + decisionInterval(level, plan.roll);
  return plan;
}

function chooseRival(room: Room, bot: Player, plan: Plan, level: Level) {
  let target: Player | undefined,
    best = Infinity;
  for (const p of room.players) {
    if (p === bot || !p.playing || !p.eligible || !p.alive || sameTeam(bot, p)) continue;
    const d = Math.hypot(p.x - bot.x, p.y - bot.y);
    // Stick with a chase. A reckless pusher is also tempted by an exposed rival.
    const edge = room.game === 'push' ? Math.hypot(p.x - 6, p.y - 4) : 0;
    const score =
      d +
      plan.roll() * level.drift * 1.35 -
      (p.color === plan.rival ? 0.82 : 0) -
      edge * plan.risk * 0.45;
    if (score < best) {
      best = score;
      target = p;
    }
  }
  return target;
}

function flee(bot: Player, target: Player, angle: number, side: number) {
  let best = -Infinity,
    heading = angle + Math.PI;
  // Compare escape lanes once per turn, giving the chosen side a small preference.
  for (let i = -3; i <= 3; i++) {
    const a = angle + Math.PI + (i * Math.PI) / 4;
    const dx = Math.cos(a),
      dy = Math.sin(a);
    const x = bot.x + dx * 1.8,
      y = bot.y + dy * 1.8;
    const wall = Math.min(x, 12 - x, y, 8 - y);
    // Prefer continuing a run down the wall over flipping between two
    // nearly equivalent escape routes on successive decisions.
    const momentum = dx * bot.input.x + dy * bot.input.y;
    const score =
      Math.hypot(x - target.x, y - target.y) +
      Math.min(1, wall) * 2 +
      i * side * 0.13 +
      0.68 * momentum;
    if (score > best) {
      best = score;
      heading = a;
    }
  }
  return heading;
}

// Remember a heading rather than a live Player reference. A human can dodge
// after seeing the windup. A change of bomb carrier cancels the old dash.
export function contactMove(room: Room, bot: Player, plan: Plan, level: Level, now: number) {
  const holder = room.bomb?.holder ?? -1;
  const edge =
    room.game === 'push' ? pushRadius(Math.max(0, now - room.phaseStartedAt - plan.lag)) : Infinity;
  const ready = now >= bot.dashReadyAt || bot.bonus > 0;
  const radius = Math.hypot(bot.x - 6, bot.y - 4);
  const braking =
    room.game === 'push' &&
    bot.push &&
    bot.push.x * (bot.x - 6) + bot.push.y * (bot.y - 4) > 0.4 &&
    radius > edge - 0.65 * level.awareness;
  if (plan.goal && now < plan.until && !braking && (!room.teamSize || holder === plan.holder)) {
    const dir = plan.goal;
    const reach = CONFIG.dashDistance / Math.hypot(dir.x, dir.y);
    const dash =
      plan.rush &&
      ready &&
      holder === plan.holder &&
      Math.hypot(bot.x + dir.x * reach - 6, bot.y + dir.y * reach - 4) <
        edge - 0.15 * level.awareness;
    plan.rush = false;
    return { dir, dash };
  }
  const { roll, risk, side } = plan;
  plan.until = now + Math.max(plan.next - now + 75, plan.lag * (0.65 + roll() * 0.45) + 120);
  plan.holder = holder;
  plan.rush = false;
  const retreat = braking || radius > edge * (0.67 + 0.19 * risk - 0.12 * level.awareness);
  const carrier =
    room.game === 'bomb' && holder !== bot.color
      ? room.players.find((p) => p.color === holder && p.alive && p.eligible && p.playing)
      : undefined;
  const supporting = carrier && sameTeam(bot, carrier);
  const escaping = !!carrier && !supporting;
  const target = escaping ? carrier : retreat ? undefined : chooseRival(room, bot, plan, level);
  let angle = Math.atan2(4 - bot.y, 6 - bot.x);
  if (target) {
    plan.rival = target.color;
    const dx = target.x - bot.x,
      dy = target.y - bot.y,
      distance = Math.hypot(dx, dy);
    const aim = Math.atan2(dy, dx) + (roll() - 0.5) * level.drift * 0.86;
    const reach = escaping ? 1.1 + level.awareness * 0.85 : 1.6 + risk * 0.52;
    plan.rush =
      !supporting &&
      ready &&
      distance < reach &&
      roll() < 0.48 + 0.26 * risk + 0.22 * level.awareness;
    if (escaping) angle = flee(bot, target, aim, side);
    else if (supporting) {
      // Cut off the escape route on the far side of the opponent. Don't
      // dash into them and send them further away from our bomb carrier.
      const x = target.x - carrier.x,
        y = target.y - carrier.y;
      const lead = 1.2 / Math.max(1, Math.hypot(x, y));
      angle = Math.atan2(dy + y * lead, dx + x * lead) + side * level.drift * 0.2;
    } else {
      const circle = room.game === 'push' && !plan.rush && distance < 2.6;
      angle = aim + side * (circle ? 0.48 + roll() * 0.63 : 0.08) * (1 - risk);
    }
  }
  const pace = 1 - level.drift * roll() * 0.18;
  plan.goal = { x: Math.cos(angle) * pace, y: Math.sin(angle) * pace };
  return { dir: plan.goal, dash: false };
}

// scheduleTiles is sorted by hidden fall time. Scan a small spatial window in
// fixed board order so even tie breaks cannot leak the upcoming sequence.
const boards = new WeakMap<Tile[], Tile[]>();
function tileAt(tiles: Tile[], x: number, y: number) {
  if (x < 0 || y < 0 || x >= CONFIG.cols || y >= CONFIG.rows) return;
  let cells = boards.get(tiles);
  if (!cells) {
    cells = [];
    for (const t of tiles) cells[t.y * CONFIG.cols + t.x] = t;
    boards.set(tiles, cells);
  }
  return cells[y * CONFIG.cols + x];
}

export function tileGoal(
  room: Room,
  bot: Player,
  plan: Plan,
  level: Level,
  now: number,
  noticeMs: number,
) {
  const current = tileAt(room.tiles, Math.floor(bot.x), Math.floor(bot.y));
  const urgent = !current || current.fallsAt - now < 520;
  if (
    !plan.tile ||
    now >= plan.until ||
    plan.tile.fallsAt - now < 480 ||
    (urgent && current === plan.tile)
  ) {
    let best = -Infinity;
    let choice: Tile | undefined;
    const radius = 3;
    const x = Math.floor(bot.x),
      y = Math.floor(bot.y);
    for (let row = Math.max(0, y - radius); row <= Math.min(y + radius, CONFIG.rows - 1); row++) {
      for (let col = Math.max(0, x - radius); col <= Math.min(x + radius, CONFIG.cols - 1); col++) {
        const tile = tileAt(room.tiles, col, row);
        if (!tile) continue;
        const time = Math.min(tile.fallsAt - now, noticeMs);
        if (time <= 350) continue;
        const cx = col + 0.5,
          cy = row + 0.5;
        const dist = Math.hypot(cx - bot.x, cy - bot.y);
        if (dist > radius + 0.25) continue;
        const margin = Math.min(col, CONFIG.cols - 1 - col, row, CONFIG.rows - 1 - row);
        let crowd = 0;
        for (const p of room.players) {
          if (p === bot || !p.playing || !p.alive || !p.eligible) continue;
          const dx = p.x - cx,
            dy = p.y - cy;
          const squared = dx * dx + dy * dy;
          if (squared < 1.44) crowd += (1.2 - Math.sqrt(squared)) * 2.5;
        }
        // Account for the visible gap on the way to a tempting landing.
        // A runner without a dash should prefer an unbroken route.
        const mid =
          dist > 1.1
            ? tileAt(room.tiles, Math.floor((bot.x + cx) / 2), Math.floor((bot.y + cy) / 2))
            : current;
        const blocked = !mid || mid.fallsAt - now < 180;
        const canJump =
          (now >= bot.dashReadyAt || bot.bonus > 0) && dist < CONFIG.dashDistance + 0.6;
        const score =
          time * 0.0018 +
          margin * 0.35 -
          dist * 1.15 -
          crowd +
          plan.roll() * level.tileNoise -
          (blocked && !canJump ? level.awareness * 2.4 : 0) -
          (tile === current && time < noticeMs ? 0.65 + plan.risk * 0.5 : 0);
        if (score > best) {
          best = score;
          choice = tile;
        }
      }
    }
    plan.tile = choice;
    plan.until = now + 225 + plan.lag * 0.35 + plan.roll() * 320;
    if (!choice) return;
    const offset = 0.26 * level.drift;
    plan.goal = {
      x: choice.x + 0.5 + (plan.roll() * 2 - 1) * offset,
      y: choice.y + 0.5 + (plan.roll() * 2 - 1) * offset,
    };
  }
  if (!plan.goal) return;
  const mid = tileAt(
    room.tiles,
    Math.floor((bot.x + plan.goal.x) / 2),
    Math.floor((bot.y + plan.goal.y) / 2),
  );
  return { target: plan.goal, urgent, gap: !mid || mid.fallsAt - now <= 120 };
}

// No access to future respawns. Hold a visible pickup long enough for another
// player to beat the bot to it. When empty handed, scout a section of the floor.
export function batteryGoal(
  room: Room,
  bot: Player,
  plan: Plan,
  level: Level,
  now: number,
  seen: number,
  bank: boolean,
  values: boolean,
  dock: Point,
) {
  if (now >= plan.until || bot.carried.length !== plan.carried) {
    plan.until = now + 210 + plan.lag * 0.64 + plan.roll() * 385;
    plan.carried = bot.carried.length;
    plan.goal = undefined;
    let best = -Infinity;
    if (!bank)
      for (const b of room.batteries) {
        if (!b.active) continue;
        const dist = Math.hypot(b.x - bot.x, b.y - bot.y);
        const danger = BATTERY_TRAPS.some(
          (t) => trapPhase(seen, t.offset) !== 'safe' && Math.hypot(b.x - t.x, b.y - t.y) < 0.85,
        );
        const race = pickupRace(room, bot, b, dist, 0.35);
        const penalty = race === 'teammate' ? 3.5 : race ? level.awareness * (1.35 - plan.risk) : 0;
        const score =
          ((values ? b.value : 1) * 2.4) / (dist + 0.55) -
          (danger ? 3 * level.awareness : 0) -
          penalty +
          plan.roll() * level.drift * 0.55;
        if (score > best) {
          best = score;
          plan.goal = { x: b.x, y: b.y };
        }
      }
    if (!plan.goal && !plan.carried)
      plan.goal = { x: 6 + plan.side * (1 + plan.roll() * 3.6), y: 1 + plan.roll() * 4.7 };
  }
  return plan.goal ?? dock;
}
