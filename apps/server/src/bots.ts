import { randomUUID } from 'node:crypto';
import {
  BATTERY_TRAPS,
  COIN_SLOTS, RACE_GATES, BRIDGE_HALF_WIDTH, raceBridge, raceSaw, icePad, laserField, meteorField,
  CONFIG,
  DEFAULT_BOT_DIFFICULTY,
  FREE_SKINS,
  batteryDock,
  doorSymbols,
  makePlayer,
  normalize,
  pushRadius,
  seeded,
  safeZone,
  trapPhase,
  type BotDifficulty,
  type DoorStage,
  type Player,
  type Point,
  type Room,
} from '../../../packages/shared/src/index.js';

const BOT_NAMES = {
  ar: ['آلي شرارة', 'بوت زعتر', 'كابتن فلفل', 'نينجا خردة', 'دي جي برق'],
  en: ['SparkBot', 'SproutBot', 'TurboBot', 'ShadowBot', 'BeatBot'],
} as const;

const EMOJIS = ['🔥', '😂', '💚', '👀', '😎'] as const;

// Each decision lasts less than inputTtl, so the referee processes ordinary movement inputs.
const LEVELS = {
  easy: {
    pace: 0.58, thinkMs: 220, reactionMs: 850, drift: 0.95,
    tileNoise: 1.3, dashRange: Infinity, awareness: 0.15, doorError: 0.36,
  },
  medium: {
    pace: 0.77, thinkMs: 150, reactionMs: 480, drift: 0.55,
    tileNoise: 0.75, dashRange: 5.5, awareness: 0.58, doorError: 0.18,
  },
  hard: {
    pace: 1, thinkMs: 65, reactionMs: 190, drift: 0.22,
    tileNoise: 0.35, dashRange: 3.4, awareness: 1, doorError: 0.04,
  },
} as const;

export function addBotToRoom(
  room: Room, now: number, lang: 'ar' | 'en' = 'ar',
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
  move(bot, dist <= deadzone ? { x: 0, y: 0 } : { x: dx / dist, y: dy / dist }, now);
}

// Rotate play styles each match. Multiple easy seats should not all chase the
// same target with the same timing. No decision depends on the human's score.
const EASY_STYLES = ['reckless', 'cautious', 'greedy', 'distracted', 'focused'] as const;

const doorMemory = new WeakMap<Player, {
  stage: DoorStage;
  pick: number;
  rejected: number[];
  lastErrorAt?: number;
}>();

// Choose independent, irregular waypoints in the visible area. Hold each
// decision long enough to move deliberately rather than rerolling every tick.
const zonePlans = new WeakMap<Player, {
  start: number;
  until: number;
  delay: number;
  target: Point;
  dash: boolean;
}>();

function maybeReact(room: Room, bot: Player, now: number, salt: number) {
  if (now < bot.emojiUntil + 4500) return;
  const rng = seeded(room.seed + room.round * 131 + bot.color * 37 + salt);
  if (rng() < 0.22) {
    bot.emoji = EMOJIS[Math.floor(rng() * EMOJIS.length)];
    bot.emojiUntil = now + 2200;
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
    if (bot.inputAt >= room.phaseStartedAt && now - bot.inputAt < level.thinkMs)
      continue;

    if (room.phase === 'vote') {
      if (elapsed < 380 + bot.color * 170) continue;
      const rng = seeded(room.seed + room.round * 97 + bot.color * 53);
      const pick = rng() < 0.5 ? 0 : 1;
      const targetX = pick === 0 ? 1.8 + rng() * 2.4 : 7.8 + rng() * 2.4;
      const targetY = 2.0 + rng() * 3.4;
      steerTo(bot, { x: targetX, y: targetY }, now, 0.22);
      continue;
    }

    if (elapsed < level.reactionMs) continue;
    if (room.game === 'laser') {
      const beam = laserField(elapsed, room.vote!.selected).at(-1);
      if (beam) steerTo(bot, beam.vertical ? { x: 5 + bot.color * 0.42, y: beam.gap } :
        { x: beam.gap, y: 3 + bot.color * 0.39 }, now);
      continue;
    }
    if (room.game === 'meteors') {
      const rocks = meteorField(elapsed, room.vote!.selected, room.stormSeed!);
      let best = -Infinity, goal: Point = bot;
      for (let i = 0; i <= 8; i++) {
        const angle = i * Math.PI / 4 + bot.color;
        const x = bot.x + (i ? 1.85 * Math.cos(angle) : 0);
        const y = bot.y + (i ? 1.85 * Math.sin(angle) : 0);
        if (x < 0.28 || x > 11.72 || y < 0.28 || y > 7.72) continue;
        let clearance = 1;
        for (const m of rocks) clearance = Math.min(clearance, Math.hypot(m.x - x, m.y - y) - m.radius);
        const score = clearance + (i ? 0 : 0.34);
        if (score > best) { best = score; goal = { x, y }; }
      }
      steerTo(bot, goal, now);
      continue;
    }
    if (room.game === 'ice') {
      const target = icePad(elapsed + level.awareness * 390, room.vote!.selected);
      steerTo(bot, { x: target.x - (bot.push?.x ?? 0) * 0.36,
        y: target.y - (bot.push?.y ?? 0) * 0.36 }, now);
      continue;
    }
    if (room.game === 'racing') {
      if (bot.trapUntil > now) continue;
      const stage = bot.roundValue % 3;
      const x = RACE_GATES[stage] ?? 11.65;
      const crossing = bot.x >= x - BRIDGE_HALF_WIDTH - 0.12;
      const bridge = raceBridge(elapsed + (crossing ? 0 : 210), room.vote!.selected, stage);
      const align = stage !== 2 && !crossing && Math.abs(bot.y - bridge.y) > bridge.half * 0.7;
      const y = stage === 2 || crossing ? bot.y : bridge.y;
      const avoid = stage === 1 && bot.x < 6 && Math.abs(raceSaw(elapsed + 190) - bot.y) < 0.76;
      steerTo(bot, { x: align ? x - 1.3 : x + 1.5,
        y: avoid ? bot.y + (bot.y < 4 ? 1.25 : -1.25) : y }, now, 0.08);
      continue;
    }
    if (room.game === 'coins') {
      let goal: Point | undefined, best = Infinity;
      for (const [i, slot] of COIN_SLOTS.entries()) {
        if (!(room.coins! & (1 << i))) continue;
        const d = Math.hypot(bot.x - slot.x, bot.y - slot.y);
        if (d < best) { goal = slot; best = d; }
      }
      const target = room.players.find(q => q !== bot && q.eligible && q.playing && q.roundValue &&
        now >= q.trapUntil && Math.hypot(q.x - bot.x, q.y - bot.y) < 1.95);
      if (target && now >= bot.dashReadyAt && now >= bot.trapUntil && level.awareness > 0.2) {
        bot.faceX = target.x - bot.x;
        bot.faceY = target.y - bot.y;
        tryDash(room, bot, now);
      }
      steerTo(bot, goal ?? target ?? {x: 6, y: 4}, now);
      continue;
    }
    if (room.game === 'bomb' && room.bomb) {
      const carrying = room.bomb.holder === bot.color;
      let target: Player | undefined, distance = Infinity;
      for (const other of room.players) {
        if (other === bot || !other.alive || !other.playing || !other.eligible) continue;
        if (!carrying && other.color !== room.bomb.holder) continue;
        const d = Math.hypot(other.x - bot.x, other.y - bot.y);
        if (d < distance) { target = other; distance = d; }
      }
      if (!target) continue;
      const jitter = seeded(room.seed + bot.color * 57 + Math.floor(elapsed / 700))() - 0.5;
      const angle = Math.atan2(target.y - bot.y, target.x - bot.x) + jitter * level.drift * 0.58;
      let x = Math.cos(angle), y = Math.sin(angle);
      if (!carrying) {
        // Choose an escape lane along the wall instead of running into a corner.
        let best = -Infinity;
        for (let i = 0; i < 8; i++) {
          const a = angle + i * Math.PI / 4;
          const dx = Math.cos(a), dy = Math.sin(a);
          const tx = bot.x + dx * 1.75, ty = bot.y + dy * 1.75;
          const margin = Math.min(tx, 12 - tx, ty, 8 - ty);
          const score = Math.hypot(tx - target.x, ty - target.y) + Math.min(1, margin) * 2;
          if (score > best) { x = dx; y = dy; best = score; }
        }
      }
      move(bot, { x, y }, now);
      if ((now >= bot.dashReadyAt || bot.bonus > 0) &&
          distance < (carrying ? 2.1 : 0.92 + level.awareness * 0.7)) {
        bot.faceX = x;
        bot.faceY = y;
        tryDash(room, bot, now);
      }
      continue;
    }
    if (room.game === 'push') {
      const edge = pushRadius(elapsed);
      let target: Player | undefined, distance = Infinity;
      for (const other of room.players) {
        if (other === bot || !other.playing || !other.eligible || !other.alive) continue;
        const d = Math.hypot(other.x - bot.x, other.y - bot.y);
        if (d < distance) {
          target = other;
          distance = d;
        }
      }
      const retreat = Math.hypot(bot.x - 6, bot.y - 4) > edge * 0.77;
      if (!target || retreat) {
        steerTo(bot, { x: 6, y: 4 }, now);
        continue;
      }
      const rng = seeded(room.seed + bot.color * 31 + Math.floor(elapsed / 900));
      const angle = Math.atan2(target.y - bot.y, target.x - bot.x) + (rng() - 0.5) * level.drift;
      const x = Math.cos(angle), y = Math.sin(angle);
      move(bot, { x, y }, now);
      if (
        distance < 1.45 + level.awareness * 0.68 &&
        Math.hypot(bot.x + x * CONFIG.dashDistance - 6, bot.y + y * CONFIG.dashDistance - 4) < edge &&
        (now >= bot.dashReadyAt || bot.bonus > 0)
      ) {
        bot.faceX = x;
        bot.faceY = y;
        tryDash(room, bot, now);
      }
      continue;
    }
    const easy = difficulty === 'easy';
    const offset = easy ? Math.floor(seeded(room.seed)() * EASY_STYLES.length) : 0;
    const style = easy ? EASY_STYLES[(offset + bot.color) % EASY_STYLES.length] : undefined;
    // In a group the player has to beat the fastest bot. Give easy bots more
    // time to choose a door and less time to notice collapsing tiles.
    const crowded = easy && (room.game === 'tiles' || room.game === 'doors') &&
      room.players.filter((p) => p.bot && p.playing && p.botDifficulty === 'easy').length >= 3;
    if (room.game === 'zone') {
      const wanders = easy && style !== 'cautious';
      let plan = zonePlans.get(bot);
      if (!plan || plan.start !== room.phaseStartedAt || now >= plan.until) {
        const rng = seeded(room.seed + room.round * 131 + bot.color * 719 + Math.floor(elapsed) * 3571);
        const distracted = rng() < 0.08 + level.drift * 0.13;
        const hesitation = wanders ? rng() * (style === 'distracted' ? 420 : 240) : 0;
        const reaction = style === 'cautious'
          ? 450 + 400 * seeded(room.seed + bot.color * 719 + room.round * 131)()
          : level.reactionMs;
        const delay = Math.max(75, reaction * (0.1 + rng() * 0.35)) +
          (distracted ? 400 : 0) + hesitation;
        const seen = safeZone(Math.max(0, elapsed - delay), room.vote!.selected);
        const risk = 0.38 + level.drift * 0.46;
        const wait = elapsed > 1200 && rng() < 0.08 + level.drift * 0.1;
        plan = {
          start: room.phaseStartedAt,
          until: now + (wait ? 250 + rng() * 400 : 500 + rng() * 1150),
          delay,
          target: wait ? { x: bot.x, y: bot.y } : {
            x: seen.x + (rng() * 2 - 1) * seen.halfWidth * risk,
            y: seen.y + (rng() * 2 - 1) * seen.halfHeight * risk,
          },
          dash: rng() < level.awareness,
        };
        zonePlans.set(bot, plan);
      }
      const zone = safeZone(Math.max(0, elapsed - plan.delay), room.vote!.selected);
      const nearEdge = Math.abs(bot.x - zone.x) > zone.halfWidth * 0.68 ||
        Math.abs(bot.y - zone.y) > zone.halfHeight * 0.68;
      // React to danger in the last observed zone, never to its future trajectory.
      if (nearEdge) {
        plan.target = { x: zone.x, y: zone.y };
        plan.until = Math.min(plan.until, now + 450);
      }
      // Even cautious beginners stray off-centre on the slower vertical route.
      let limit = Math.min(0.82, Math.min(zone.halfWidth, zone.halfHeight) * 0.28);
      if (wanders) limit = style === 'reckless' ? 0.85 : 0.72;
      else if (style === 'cautious' && room.vote!.selected === 1) limit = Math.max(0.55, limit);
      const dx = Math.max(zone.x - zone.halfWidth * limit,
        Math.min(plan.target.x, zone.x + zone.halfWidth * limit)) - bot.x;
      const dy = Math.max(zone.y - zone.halfHeight * limit,
        Math.min(plan.target.y, zone.y + zone.halfHeight * limit)) - bot.y;
      const dist = Math.hypot(dx, dy);
      const reach = CONFIG.speed * level.pace * (level.thinkMs / 1000);
      const scale = dist < 0.08 ? 0 : 1 / Math.max(dist, reach);
      move(bot, { x: dx * scale, y: dy * scale }, now);
      if (nearEdge && difficulty !== 'easy' && dist > CONFIG.dashDistance && plan.dash) {
        plan.dash = false;
        bot.faceX = dx / dist;
        bot.faceY = dy / dist;
        try {
          tryDash(room, bot, now);
        } catch {
          /* Dash on cooldown */
        }
      }
      continue;
    }
    if (room.game === 'tiles') {
      const bucket = Math.floor(elapsed / 240);
      const rng = seeded(room.seed + room.round * 59 + bot.color * 41 + bucket);
      const curX = Math.floor(bot.x),
        curY = Math.floor(bot.y);
      const currentTile = room.tiles.find((t) => t.x === curX && t.y === curY);
      const urgent = !currentTile || currentTile.fallsAt - now < 520;

      const noticeMs = easy
        ? Math.min(CONFIG.tileWarningMs, crowded || style === 'reckless' ? 1000 : 1250)
        : CONFIG.tileWarningMs;
      let best: { x: number; y: number; score: number; dist: number } | null = null;
      for (const tile of room.tiles) {
        const timeLeft = tile.fallsAt - now;
        if (timeLeft <= 350) continue;
        const cx = tile.x + 0.5,
          cy = tile.y + 0.5;
        const dist = Math.hypot(cx - bot.x, cy - bot.y);
        if (dist > 4.2) continue;
        const edgeMargin = Math.min(tile.x, 11 - tile.x, tile.y, 7 - tile.y);
        const crowdPenalty = room.players.reduce((acc, other) => {
          if (other.id === bot.id || !other.alive || !other.playing) return acc;
          const d = Math.hypot(other.x - cx, other.y - cy);
          return d < 1.2 ? acc + (1.2 - d) * 2.5 : acc;
        }, 0);
        // Tiles outside the visible warning window should all look equally safe.
        const safety = Math.min(timeLeft, noticeMs) / 1000;
        const score = safety * 1.8 + edgeMargin * 0.35 - dist * 1.15 - crowdPenalty + rng() * level.tileNoise;
        if (!best || score > best.score) best = { x: cx, y: cy, score, dist };
      }

      if (best) {
        steerTo(bot, best, now, 0.18);
        const midX = Math.floor((bot.x + best.x) / 2),
          midY = Math.floor((bot.y + best.y) / 2);
        const midTile = room.tiles.find((t) => t.x === midX && t.y === midY);
        const gapAhead = !midTile || midTile.fallsAt <= now + 120;
        const shouldDash = difficulty === 'hard' ? urgent || gapAhead : difficulty === 'medium' && gapAhead;
        if (shouldDash && best.dist >= 1.1) {
          const dir = normalize(best.x - bot.x, best.y - bot.y);
          if (dir.x || dir.y) {
            bot.faceX = dir.x;
            bot.faceY = dir.y;
          }
          try {
            tryDash(room, bot, now);
            maybeReact(room, bot, now, bucket);
          } catch {
            /* Dash on cooldown */
          }
        }
      } else move(bot, { x: 0, y: 0 }, now);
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
      const dock = batteryDock(elapsed);
      const roundLeft = room.endsAt - now;
      const dockOffset = (bot.color - 2.5) * 0.18;
      const distToCurrentDock = Math.hypot(dock.x + dockOffset - bot.x, 6.95 - bot.y);
      const timeToCurrentDockMs = (distToCurrentDock / (CONFIG.speed * level.pace * paceScale)) * 1000;
      const useNextDock =
        dock.remainingMs < Math.min(1100, timeToCurrentDockMs + 150) * level.awareness;
      const targetDockX = useNextDock ? dock.nextX : dock.x;
      const waitingWiggle = useNextDock ? Math.sin(elapsed / 220 + bot.color) * 0.55 : 0;
      const dockGoal: Point = { x: targetDockX + dockOffset + waitingWiggle, y: 6.95 };

      const shouldDeposit =
        bot.carried.length >= 3 ||
        (style !== 'greedy' && bot.carried.length >= 2 && distToCurrentDock < 4.5) ||
        (bot.carried.length >= 1 && roundLeft < 6500);

      let goal: Point | null = shouldDeposit ? dockGoal : null;
      if (!goal) {
        let bestScore = -Infinity;
        for (const b of room.batteries) {
          if (!b.active || now < (b.pickupAt ?? 0)) continue;
          const dist = Math.hypot(b.x - bot.x, b.y - bot.y);
          const nearDanger = BATTERY_TRAPS.some(
            (t) =>
              trapPhase(elapsed, t.offset) !== 'safe' && Math.hypot(b.x - t.x, b.y - t.y) < 0.85,
          );
          const contested = room.players.some(
            (other) =>
              other.id !== bot.id &&
              other.playing &&
              other.alive &&
              other.carried.length < 3 &&
              Math.hypot(b.x - other.x, b.y - other.y) + 0.35 < dist,
          );
          const value = easy && style !== 'greedy' ? 1 : b.value;
          const score =
            (value * 2.4) / (dist + 0.55) -
            (nearDanger ? 3 * level.awareness : 0) -
            (contested ? 0.9 * level.awareness : 0);
          if (score > bestScore) {
            bestScore = score;
            goal = { x: b.x, y: b.y };
          }
        }
      }

      if (!goal) {
        if (bot.carried.length > 0) {
          goal = dockGoal;
        } else {
          let soonest: { x: number; y: number; readyAt: number } | null = null;
          for (const b of room.batteries) {
            if (b.dropped && !b.active) continue;
            const readyAt = b.active ? (b.pickupAt ?? now) : b.respawnAt;
            if (!soonest || readyAt < soonest.readyAt) soonest = { x: b.x, y: b.y, readyAt };
          }
          const anchor = soonest ?? { x: 6, y: 3.4 };
          const roamAngle = elapsed / 650 + (room.seed + bot.color) * 1.05;
          goal = {
            x: Math.max(0.8, Math.min(11.2, anchor.x + Math.cos(roamAngle) * 0.75)),
            y: Math.max(0.8, Math.min(6.0, anchor.y + Math.sin(roamAngle) * 0.65)),
          };
        }
      }

      const gx = goal.x - bot.x,
        gy = goal.y - bot.y;
      const distToGoal = Math.hypot(gx, gy);
      let moveX = distToGoal > 1e-4 ? gx / distToGoal : 0,
        moveY = distToGoal > 1e-4 ? gy / distToGoal : 0;
      for (const trap of BATTERY_TRAPS) {
        if (trapPhase(elapsed, trap.offset) === 'safe') continue;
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
      move(bot, { x: dir.x * paceScale, y: dir.y * paceScale }, now);

      const clearOfTraps = BATTERY_TRAPS.every(
        (t) =>
          trapPhase(elapsed, t.offset) === 'safe' ||
          Math.hypot(bot.x + dir.x * 1.2 - t.x, bot.y + dir.y * 1.2 - t.y) > 0.9,
      );
      if (distToGoal > level.dashRange && clearOfTraps && (dir.x || dir.y)) {
        bot.faceX = dir.x;
        bot.faceY = dir.y;
        try {
          tryDash(room, bot, now);
        } catch {
          /* Dash on cooldown */
        }
      }
      continue;
    }

    if (room.game === 'doors') {
      const stage = room.doors[bot.doorStage];
      if (!stage) continue;
      const stageAge = now - bot.doorStageAt;
      let memory = doorMemory.get(bot);
      if (memory?.stage !== stage) {
        const rng = seeded(room.seed + room.round * 73 + bot.color * 29 + bot.doorStage * 17);
        const missedClue = easy && room.vote?.selected === 0 && stageAge > CONFIG.doorClueMs;
        const alternatives = missedClue ? stage.symbols : stage.symbols.filter((s) => s !== stage.target);
        const firstPick = missedClue || rng() < level.doorError
          ? alternatives[Math.floor(rng() * alternatives.length)]
          : stage.target;
        memory = { stage, pick: firstPick, rejected: [] };
        doorMemory.set(bot, memory);
        if (bot.feedback?.kind === 'correctDoor') maybeReact(room, bot, now, bot.doorStage);
      }
      const retry = bot.feedback?.kind === 'wrongDoor' && bot.feedback.at >= bot.doorStageAt;
      const thinkingSince = retry ? bot.feedback!.at : bot.doorStageAt;
      const swaps = room.vote?.selected === 1;
      if (retry && memory.lastErrorAt !== thinkingSince) {
        memory.lastErrorAt = thinkingSince;
        memory.rejected.push(memory.pick);
        // With a faded clue, eliminate rejected symbols instead of recovering
        // the correct answer from the referee after a mistake.
        if (easy && !swaps && stageAge > CONFIG.doorClueMs) {
          const remaining = stage.symbols.filter((symbol) => !memory.rejected.includes(symbol));
          const roll = seeded(room.seed + bot.color * 139 + bot.doorStage * 59 + room.round)();
          memory.pick = remaining[Math.floor(roll * remaining.length)];
        } else {
          memory.pick = stage.target;
        }
      }
      let readMs = level.reactionMs * 1.5 + bot.color * 65;
      if (easy) {
        const roll = seeded(room.seed + bot.color * 79 + bot.doorStage * 233 + memory.rejected.length * 1109);
        readMs = (style === 'focused' ? 1550 : 1750) + (crowded ? 550 : 0) + 1050 * roll();
      }
      if (now - thinkingSince < readMs) continue;
      if (swaps && stageAge < CONFIG.doorSwapMs + level.reactionMs) {
        steerTo(bot, { x: 6 + (bot.color - 2.5) * 0.5, y: 3.6 }, now, 0.25);
        continue;
      }
      const chosenIdx = doorSymbols(stage, swaps).indexOf(memory.pick);
      const doorX = [3, 6, 9][chosenIdx];
      const xDiff = Math.abs(bot.x - doorX);
      const target = xDiff > 0.55 ? { x: doorX, y: Math.min(bot.y, 3.2) } : { x: doorX, y: 1.1 };
      steerTo(bot, target, now, 0.1);
    }
  }
}
