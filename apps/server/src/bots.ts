import { randomUUID } from 'node:crypto';
import {
  BATTERY_TRAPS,
  isArcade,
  CONFIG,
  DEFAULT_BOT_DIFFICULTY,
  FREE_SKINS,
  batteryDock,
  doorSymbols,
  makePlayer,
  seeded,
  safeZone,
  trapPhase,
  type BotDifficulty,
  type DoorStage,
  type Player,
  type Point,
  type Room,
} from '../../../packages/shared/src/index.js';
import { planArcadeMove } from './arcadeBots.js';
import { batteryGoal, classicDecision, contactMove, tileGoal } from './classicBots.js';
import { assignSeat } from './teams.js';

const BOT_NAMES = {
  ar: ['آلي شرارة', 'بوت زعتر', 'كابتن فلفل', 'نينجا خردة', 'دي جي برق'],
  en: ['SparkBot', 'SproutBot', 'TurboBot', 'ShadowBot', 'BeatBot'],
} as const;

const EMOJIS = ['🔥', '😂', '💚', '👀', '😎'] as const;

// Each decision lasts less than inputTtl, so the referee processes ordinary movement inputs.
const LEVELS = {
  easy: {
    pace: 0.58,
    thinkMs: 220,
    reactionMs: 850,
    drift: 0.95,
    tileNoise: 1.3,
    dashRange: Infinity,
    awareness: 0.15,
    doorError: 0.36,
  },
  medium: {
    pace: 0.77,
    thinkMs: 150,
    reactionMs: 480,
    drift: 0.55,
    tileNoise: 0.75,
    dashRange: 5.5,
    awareness: 0.58,
    doorError: 0.18,
  },
  hard: {
    pace: 1,
    thinkMs: 65,
    reactionMs: 190,
    drift: 0.22,
    tileNoise: 0.35,
    dashRange: 3.4,
    awareness: 1,
    doorError: 0.04,
  },
} as const;

export function addBotToRoom(
  room: Room,
  now: number,
  lang: 'ar' | 'en' = 'ar',
  difficulty: BotDifficulty = DEFAULT_BOT_DIFFICULTY,
): Player {
  const color = Array.from({ length: CONFIG.maxPlayers }, (_, i) => i).find(
    (c) => !room.players.some((p) => p.color === c),
  );
  if (color === undefined) throw new Error('ROOM_FULL');
  const existingNames = new Set(room.players.map((p) => p.name));
  const pool = BOT_NAMES[lang];
  const name =
    pool.find((candidate) => !existingNames.has(candidate)) ||
    `${lang === 'ar' ? 'بوت' : 'Bot'} ${color + 1}`;
  const usedSkins = new Set(room.players.map((p) => p.skin));
  const skin = FREE_SKINS.find((s) => !usedSkins.has(s)) || FREE_SKINS[color % FREE_SKINS.length];
  const bot = makePlayer(randomUUID(), name, color, skin, now, true);
  bot.botDifficulty = difficulty;
  assignSeat(room, bot);
  room.players.push(bot);
  return bot;
}

function move(bot: Player, dir: Point, now: number) {
  const { pace } = LEVELS[bot.botDifficulty ?? DEFAULT_BOT_DIFFICULTY];
  bot.input = { x: dir.x * pace, y: dir.y * pace, seq: ++bot.lastSeq };
  bot.inputAt = now;
}

function steerTo(bot: Player, target: Point, now: number, deadzone = 0.16) {
  const dx = target.x - bot.x,
    dy = target.y - bot.y,
    dist = Math.hypot(dx, dy);
  // Ease off the stick at the goal instead of oscillating either side of it.
  const scale = dist <= deadzone ? 0 : 1 / Math.max(0.54, dist);
  move(bot, { x: dx * scale, y: dy * scale }, now);
}

const doorMemory = new WeakMap<
  Player,
  {
    stage: DoorStage;
    pick: number;
    rejected: number[];
    approach: number;
    readMs: number;
    lastErrorAt?: number;
  }
>();

// Choose independent, irregular waypoints in the visible area. Hold each
// decision long enough to move deliberately rather than rerolling every tick.
const zonePlans = new WeakMap<
  Player,
  {
    start: number;
    until: number;
    delay: number;
    target: Point;
    dash: boolean;
  }
>();

function maybeReact(room: Room, bot: Player, now: number, salt: number) {
  if (
    now < bot.emojiUntil + 4500 ||
    room.players.some(
      (p) =>
        p !== bot &&
        p.alive &&
        p.playing &&
        (p.emojiUntil > now || Math.hypot(p.x - bot.x, p.y - bot.y) < 1.6),
    )
  )
    return;
  const rng = seeded(room.seed + room.round * 131 + bot.color * 37 + salt);
  if (rng() < 0.22) {
    bot.emoji = EMOJIS[Math.floor(rng() * EMOJIS.length)];
    bot.emojiUntil = now + 1100;
  }
}

export function stepBots(
  room: Room,
  now: number,
  tryDash: (room: Room, player: Player, now: number) => void,
) {
  if (room.phase !== 'vote' && room.phase !== 'playing') return;
  const elapsed = Math.max(0, now - room.phaseStartedAt);

  for (const bot of room.players) {
    if (!bot.bot || !bot.playing || !bot.eligible || !bot.alive || bot.finishedAt !== null)
      continue;
    if (now < bot.dashUntil) continue;
    const difficulty = bot.botDifficulty ?? DEFAULT_BOT_DIFFICULTY;
    const level = LEVELS[difficulty];
    if (room.phase === 'playing' && isArcade(room.game)) {
      const dir = planArcadeMove(room, bot, now, level, tryDash);
      if (dir) move(bot, dir, now);
      continue;
    }
    if (room.phase === 'vote') {
      if (bot.inputAt >= room.phaseStartedAt && now - bot.inputAt < level.thinkMs) continue;
      if (elapsed < 380 + bot.color * 170) continue;
      const rng = seeded(room.seed + room.round * 97 + bot.color * 53);
      const pick = rng() < 0.5 ? 0 : 1;
      const targetX = pick === 0 ? 1.8 + rng() * 2.4 : 7.8 + rng() * 2.4;
      const targetY = 2.0 + rng() * 3.4;
      steerTo(bot, { x: targetX, y: targetY }, now, 0.22);
      continue;
    }

    const decision = classicDecision(room, bot, level, now);
    if (!decision) continue;
    const ready = now >= bot.dashReadyAt || bot.bonus > 0;
    if (room.game === 'bomb' || room.game === 'push') {
      const { dir, dash } = contactMove(room, bot, decision, level, now);
      move(bot, dir, now);
      if (dash) {
        bot.faceX = dir.x;
        bot.faceY = dir.y;
        tryDash(room, bot, now);
      }
      continue;
    }
    const easy = difficulty === 'easy';
    const style = easy ? decision.style : undefined;
    // In a group the player has to beat the fastest bot. Give easy bots more
    // time to choose a door and less time to notice collapsing tiles.
    const crowded = easy && decision.crowded;
    if (room.game === 'zone') {
      const wanders = easy && style !== 'cautious';
      let plan = zonePlans.get(bot);
      if (!plan || plan.start !== room.phaseStartedAt || now >= plan.until) {
        const rng = seeded(
          room.seed + room.round * 131 + bot.color * 719 + Math.floor(elapsed) * 3571,
        );
        const distracted = rng() < 0.08 + level.drift * 0.13;
        const hesitation = wanders ? rng() * (style === 'distracted' ? 420 : 240) : 0;
        const reaction =
          style === 'cautious'
            ? 450 + 400 * seeded(room.seed + bot.color * 719 + room.round * 131)()
            : level.reactionMs;
        const delay =
          Math.max(75, reaction * (0.1 + rng() * 0.35)) + (distracted ? 400 : 0) + hesitation;
        const seen = safeZone(Math.max(0, elapsed - delay), room.vote!.selected);
        const risk = 0.34 + level.drift * 0.42 + decision.risk * 0.12;
        const wait = elapsed > 1200 && rng() < 0.08 + level.drift * 0.1;
        plan = {
          start: room.phaseStartedAt,
          until: now + (wait ? 250 + rng() * 400 : 500 + rng() * 1150),
          delay,
          target: wait
            ? { x: bot.x, y: bot.y }
            : {
                x: seen.x + (rng() * 2 - 1) * seen.halfWidth * risk,
                y: seen.y + (rng() * 2 - 1) * seen.halfHeight * risk,
              },
          dash: rng() < level.awareness,
        };
        // Pick an open spot once per turn. Recomputing separation every
        // tick makes two bots facing each other oscillate in place.
        if (!wait && seen.halfHeight > 1.5) {
          const target = plan.target;
          for (const other of room.players) {
            if (other === bot || !other.alive || !other.eligible || !other.playing) continue;
            const dx = target.x - other.x,
              dy = target.y - other.y;
            const d = Math.hypot(dx, dy);
            if (d >= 1.6) continue;
            const push = (1.6 - d) * 0.86;
            target.x += push * (d > 0.05 ? dx / d : decision.side);
            target.y += push * (d > 0.05 ? dy / d : 0);
          }
        }
        zonePlans.set(bot, plan);
      }
      const zone = safeZone(Math.max(0, elapsed - plan.delay), room.vote!.selected);
      const nearEdge =
        Math.abs(bot.x - zone.x) > zone.halfWidth * 0.68 ||
        Math.abs(bot.y - zone.y) > zone.halfHeight * 0.68;
      // React to danger in the last observed zone, never to its future trajectory.
      if (nearEdge) {
        const offset = decision.side * decision.risk * level.drift * 0.35;
        plan.target = {
          x: zone.x + (room.vote!.selected === 1 ? zone.halfWidth * offset : 0),
          y: zone.y + (room.vote!.selected === 0 ? zone.halfHeight * offset : 0),
        };
        plan.until = Math.min(plan.until, now + 450);
      }
      // Even cautious beginners stray off-centre on the slower vertical route.
      let limit = Math.min(0.82, Math.min(zone.halfWidth, zone.halfHeight) * 0.28);
      if (wanders) limit = style === 'reckless' ? 0.85 : 0.72;
      else if (style === 'cautious' && room.vote!.selected === 1) limit = Math.max(0.55, limit);
      const { x, y } = plan.target;
      const dx =
        Math.max(zone.x - zone.halfWidth * limit, Math.min(x, zone.x + zone.halfWidth * limit)) -
        bot.x;
      const dy =
        Math.max(zone.y - zone.halfHeight * limit, Math.min(y, zone.y + zone.halfHeight * limit)) -
        bot.y;
      const dist = Math.hypot(dx, dy);
      const reach = CONFIG.speed * level.pace * ((decision.next - now + 16) / 1000);
      const scale = dist < 0.08 ? 0 : 1 / Math.max(dist, reach);
      move(bot, { x: dx * scale, y: dy * scale }, now);
      if (nearEdge && ready && difficulty !== 'easy' && dist > CONFIG.dashDistance && plan.dash) {
        plan.dash = false;
        bot.faceX = dx / dist;
        bot.faceY = dy / dist;
        tryDash(room, bot, now);
      }
      continue;
    }
    if (room.game === 'tiles') {
      const slow = crowded || style === 'reckless';
      const noticeMs = CONFIG.tileWarningMs - Math.min(750, decision.lag * (slow ? 1 : 0.68));
      const choice = tileGoal(room, bot, decision, level, now, noticeMs);
      if (!choice) {
        move(bot, { x: 0, y: 0 }, now);
        continue;
      }
      const { target, urgent, gap } = choice;
      steerTo(bot, target, now, 0.12);
      const jump = difficulty === 'hard' ? urgent || gap : difficulty === 'medium' && gap;
      const dx = target.x - bot.x,
        dy = target.y - bot.y;
      if (ready && jump && Math.hypot(dx, dy) >= 1.1) {
        bot.faceX = dx;
        bot.faceY = dy;
        tryDash(room, bot, now);
        maybeReact(room, bot, now, Math.floor(elapsed / 240));
      }
      continue;
    }

    if (room.game === 'batteries') {
      const pauseMs = easy
        ? 650 + 500 * seeded(room.seed + bot.color * 73 + bot.roundValue * 47)()
        : Math.min(level.reactionMs, 220);
      if (bot.feedback?.kind === 'deposit' && now - bot.feedback.at < pauseMs) {
        maybeReact(room, bot, now, bot.roundValue);
        move(bot, { x: 0, y: 0 }, now);
        continue;
      }
      const paceScale = easy ? 0.83 : 1;
      const seen = Math.max(0, elapsed - decision.lag * 0.65);
      const dock = batteryDock(seen);
      const roundLeft = room.endsAt - now;
      const dockOffset = decision.lane * 1.09;
      const distToCurrentDock = Math.hypot(dock.x + dockOffset - bot.x, 6.95 - bot.y);
      const timeToCurrentDockMs =
        (distToCurrentDock / (CONFIG.speed * level.pace * paceScale)) * 1000;
      const useNextDock =
        dock.remainingMs < Math.min(1100, timeToCurrentDockMs + 150) * level.awareness;
      const targetDockX = useNextDock ? dock.nextX : dock.x;
      const waitingWiggle = useNextDock ? Math.sin(elapsed / 220 + bot.color) * 0.55 : 0;
      const dockGoal: Point = { x: targetDockX + dockOffset + waitingWiggle, y: 6.95 };

      const shouldDeposit =
        bot.carried.length >= 3 ||
        (style !== 'greedy' && bot.carried.length >= 2 && distToCurrentDock < 4.5) ||
        (bot.carried.length >= 1 && roundLeft < 6500);

      const goal = batteryGoal(
        room,
        bot,
        decision,
        level,
        now,
        seen,
        shouldDeposit,
        !easy || style === 'greedy',
        dockGoal,
      );

      const gx = goal.x - bot.x,
        gy = goal.y - bot.y;
      const distToGoal = Math.hypot(gx, gy);
      let moveX = distToGoal > 1e-4 ? gx / distToGoal : 0,
        moveY = distToGoal > 1e-4 ? gy / distToGoal : 0;
      for (const trap of BATTERY_TRAPS) {
        if (trapPhase(seen, trap.offset) === 'safe') continue;
        const tx = bot.x - trap.x,
          ty = bot.y - trap.y,
          td = Math.hypot(tx, ty);
        if (td < 1.35 && td > 0.001) {
          const rx = tx / td,
            ry = ty / td;
          const strength = ((1.35 - td) / 1.35) * 2.2 * level.awareness;
          // Add a tangential component so collinear bot-trap-goal paths curve around the trap instead of stalling.
          const sideSign =
            gx * -ry + gy * rx > 0.05
              ? 1
              : gx * -ry + gy * rx < -0.05
                ? -1
                : (6 - trap.x) * -ry + (3.6 - trap.y) * rx >= 0
                  ? 1
                  : -1;
          const tanX = -ry * sideSign,
            tanY = rx * sideSign;
          moveX += rx * strength + tanX * strength * 0.75;
          moveY += ry * strength + tanY * strength * 0.75;
        }
      }
      const moveLen = Math.hypot(moveX, moveY);
      const dir =
        distToGoal < 0.12 || moveLen <= 1e-4
          ? { x: 0, y: 0 }
          : { x: moveX / moveLen, y: moveY / moveLen };
      const arrival = Math.min(1, distToGoal / 0.54);
      move(bot, { x: dir.x * paceScale * arrival, y: dir.y * paceScale * arrival }, now);

      const clearOfTraps =
        ready &&
        distToGoal > level.dashRange &&
        BATTERY_TRAPS.every(
          (t) =>
            trapPhase(seen, t.offset) === 'safe' ||
            Math.hypot(bot.x + dir.x * 1.2 - t.x, bot.y + dir.y * 1.2 - t.y) > 0.9,
        );
      if (clearOfTraps && (dir.x || dir.y)) {
        bot.faceX = dir.x;
        bot.faceY = dir.y;
        tryDash(room, bot, now);
      }
      continue;
    }

    if (room.game === 'doors') {
      const stage = room.doors[bot.doorStage];
      if (!stage) continue;
      const stageAge = now - bot.doorStageAt;
      const swaps = room.vote!.selected === 1;
      const clue = swaps || stageAge <= CONFIG.doorClueMs ? stage.target : undefined;
      let memory = doorMemory.get(bot);
      if (memory?.stage !== stage) {
        const rng = seeded(room.seed + room.round * 73 + bot.color * 29 + bot.doorStage * 17);
        const alternatives = stage.symbols.filter((s) => s !== clue);
        const firstPick =
          clue === undefined || rng() < level.doorError
            ? alternatives[Math.floor(rng() * alternatives.length)]
            : clue;
        memory = { stage, pick: firstPick, rejected: [], approach: 0, readMs: 0 };
        doorMemory.set(bot, memory);
      }
      const retry = bot.feedback?.kind === 'wrongDoor' && bot.feedback.at >= bot.doorStageAt;
      const thinkingSince = retry ? bot.feedback!.at : bot.doorStageAt;
      if (retry && memory.lastErrorAt !== thinkingSince) {
        memory.lastErrorAt = thinkingSince;
        memory.rejected.push(memory.pick);
        memory.readMs = 0;
        // With a faded clue, eliminate rejected symbols instead of recovering
        // the correct answer from the referee after a mistake.
        if (clue === undefined) {
          const remaining = stage.symbols.filter((symbol) => !memory.rejected.includes(symbol));
          memory.pick = remaining[Math.floor(decision.roll() * remaining.length)];
        } else {
          memory.pick = clue;
        }
      }
      if (!memory.readMs) {
        memory.readMs = easy
          ? (style === 'focused' ? 1550 : 1750) + (crowded ? 550 : 0) + 1050 * decision.roll()
          : level.reactionMs * (1.3 + decision.roll() * 1.35);
        memory.approach = (decision.roll() * 2 - 1) * 0.52;
      }
      if (now - thinkingSince < memory.readMs) {
        // Stage resets return everyone to the same point. Take a step aside
        // while reading, without advancing towards the answer.
        if (thinkingSince > room.phaseStartedAt && now - thinkingSince > decision.lag * 0.5)
          steerTo(bot, { x: 6 + decision.lane * 2.2, y: 6.8 }, now);
        continue;
      }
      if (swaps && stageAge < CONFIG.doorSwapMs + decision.lag) {
        steerTo(bot, { x: 6 + decision.lane * 1.8, y: 3.6 }, now, 0.25);
        continue;
      }
      const chosenIdx = doorSymbols(stage, swaps).indexOf(memory.pick);
      const doorX = [3, 6, 9][chosenIdx] + memory.approach;
      const xDiff = Math.abs(bot.x - doorX);
      const target = xDiff > 0.55 ? { x: doorX, y: Math.min(bot.y, 3.2) } : { x: doorX, y: 1.1 };
      steerTo(bot, target, now, 0.1);
    }
  }
}
