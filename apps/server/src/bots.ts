import { randomUUID } from 'node:crypto';
import {
  BATTERY_TRAPS,
  CONFIG,
  FREE_SKINS,
  batteryDock,
  doorSymbols,
  makePlayer,
  normalize,
  seeded,
  safeZone,
  trapPhase,
  type Player,
  type Point,
  type Room,
} from '../../../packages/shared/src/index.js';

const BOT_NAMES = {
  ar: ['آلي شرارة', 'بوت زعتر', 'كابتن فلفل', 'نينجا خردة', 'دي جي برق'],
  en: ['SparkBot', 'SproutBot', 'TurboBot', 'ShadowBot', 'BeatBot'],
} as const;

const EMOJIS = ['🔥', '😂', '💚', '👀', '😎'] as const;

export function addBotToRoom(room: Room, now: number, lang: 'ar' | 'en' = 'ar'): Player {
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
  room.players.push(bot);
  return bot;
}

function steerTo(bot: Player, target: Point, now: number, deadzone = 0.16): boolean {
  const dx = target.x - bot.x,
    dy = target.y - bot.y,
    dist = Math.hypot(dx, dy);
  if (dist <= deadzone) {
    bot.input = { x: 0, y: 0, seq: ++bot.lastSeq };
    bot.inputAt = now;
    return true;
  }
  const dir = normalize(dx / Math.min(1, dist), dy / Math.min(1, dist));
  bot.input = { x: dir.x, y: dir.y, seq: ++bot.lastSeq };
  bot.inputAt = now;
  return false;
}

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

    if (room.phase === 'vote') {
      if (elapsed < 380 + bot.color * 170) {
        bot.input = { x: 0, y: 0, seq: ++bot.lastSeq };
        bot.inputAt = now;
        continue;
      }
      const rng = seeded(room.seed + room.round * 97 + bot.color * 53);
      const pick = rng() < 0.5 ? 0 : 1;
      const targetX = pick === 0 ? 1.8 + rng() * 2.4 : 7.8 + rng() * 2.4;
      const targetY = 2.0 + rng() * 3.4;
      steerTo(bot, { x: targetX, y: targetY }, now, 0.22);
      continue;
    }

    // Playing phase per mini-game
    if (room.game === 'zone') {
      const zone = safeZone(elapsed + 180 - bot.color * 120, room.vote!.selected);
      const angle = elapsed / 700 + bot.color * Math.PI / 3;
      steerTo(bot, {
        x: zone.x + Math.cos(angle) * Math.min(0.24, zone.halfWidth * 0.3),
        y: zone.y + Math.sin(angle) * Math.min(0.24, zone.halfHeight * 0.3),
      }, now, 0.08);
      continue;
    }
    if (room.game === 'tiles') {
      const bucket = Math.floor(elapsed / 240);
      const rng = seeded(room.seed + room.round * 59 + bot.color * 41 + bucket);
      const curX = Math.floor(bot.x),
        curY = Math.floor(bot.y);
      const currentTile = room.tiles.find((t) => t.x === curX && t.y === curY);
      const urgent = !currentTile || currentTile.fallsAt - now < 520;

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
        const safety = Math.min(timeLeft, 9000) / 1000;
        const score = safety * 1.8 + edgeMargin * 0.35 - dist * 1.15 - crowdPenalty + rng() * 0.45;
        if (!best || score > best.score) best = { x: cx, y: cy, score, dist };
      }

      if (best) {
        steerTo(bot, best, now, 0.18);
        const midX = Math.floor((bot.x + best.x) / 2),
          midY = Math.floor((bot.y + best.y) / 2);
        const midTile = room.tiles.find((t) => t.x === midX && t.y === midY);
        const gapAhead = !midTile || midTile.fallsAt <= now + 120;
        if ((urgent || (gapAhead && best.dist >= 1.1)) && best.dist >= 0.75) {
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
      }
      continue;
    }

    if (room.game === 'batteries') {
      const dock = batteryDock(elapsed);
      const roundLeft = room.endsAt - now;
      const shouldDeposit =
        bot.carried.length >= 3 ||
        (bot.carried.length >= 2 && Math.hypot(dock.x - bot.x, 6.9 - bot.y) < 4.5) ||
        (bot.carried.length >= 1 && roundLeft < 6500);

      let goal: Point | null = null;
      if (shouldDeposit) {
        const targetDockX = dock.remainingMs < 1500 ? dock.nextX : dock.x;
        goal = { x: targetDockX + (bot.color - 2.5) * 0.18, y: 6.95 };
      } else {
        let bestScore = -Infinity;
        for (const b of room.batteries) {
          if (!b.active || now < (b.pickupAt ?? 0)) continue;
          const dist = Math.hypot(b.x - bot.x, b.y - bot.y);
          const nearDanger = BATTERY_TRAPS.some(
            (t) =>
              trapPhase(elapsed, t.offset) !== 'safe' && Math.hypot(b.x - t.x, b.y - t.y) < 0.85,
          );
          const score = (b.value * 2.4) / (dist + 0.55) - (nearDanger ? 3 : 0);
          if (score > bestScore) {
            bestScore = score;
            goal = { x: b.x, y: b.y };
          }
        }
      }

      if (goal) {
        let moveX = goal.x - bot.x,
          moveY = goal.y - bot.y;
        const distToGoal = Math.hypot(moveX, moveY);
        for (const trap of BATTERY_TRAPS) {
          if (trapPhase(elapsed, trap.offset) === 'safe') continue;
          const tx = bot.x - trap.x,
            ty = bot.y - trap.y,
            td = Math.hypot(tx, ty);
          if (td < 1.35 && td > 0.001) {
            const push = ((1.35 - td) / 1.35) * 2.6;
            moveX += (tx / td) * push;
            moveY += (ty / td) * push;
          }
        }
        const dir = distToGoal < 0.14 ? { x: 0, y: 0 } : normalize(moveX, moveY);
        bot.input = { x: dir.x, y: dir.y, seq: ++bot.lastSeq };
        bot.inputAt = now;

        const clearOfTraps = BATTERY_TRAPS.every(
          (t) =>
            trapPhase(elapsed, t.offset) === 'safe' ||
            Math.hypot(bot.x + dir.x * 1.2 - t.x, bot.y + dir.y * 1.2 - t.y) > 0.9,
        );
        if (distToGoal > 3.4 && clearOfTraps && (dir.x || dir.y)) {
          bot.faceX = dir.x;
          bot.faceY = dir.y;
          try {
            tryDash(room, bot, now);
          } catch {
            /* Dash on cooldown */
          }
        }
      }
      if (bot.feedback?.kind === 'deposit' && now - bot.feedback.at < 200) {
        maybeReact(room, bot, now, bot.roundValue);
      }
      continue;
    }

    if (room.game === 'doors') {
      const stage = room.doors[bot.doorStage];
      if (!stage) continue;
      const stageAge = now - bot.doorStageAt;
      const hesitation = 550 + bot.color * 140;
      if (stageAge < hesitation) {
        bot.input = { x: 0, y: 0, seq: ++bot.lastSeq };
        bot.inputAt = now;
        continue;
      }
      const rule = room.vote?.selected ?? 0;
      const swapped = rule === 1 && stageAge >= CONFIG.doorSwapMs;
      const symbols = doorSymbols(stage, swapped);
      const correctIdx = symbols.indexOf(stage.target);

      // Give bots believable human-like recall (~82% accuracy when clue vanishes)
      const attemptSalt = Math.floor(stageAge / 2800);
      const rng = seeded(
        room.seed + room.round * 73 + bot.color * 29 + bot.doorStage * 17 + attemptSalt,
      );
      let chosenIdx = correctIdx;
      if (rule === 0 && stageAge > 3000 && rng() > 0.82) {
        chosenIdx = (correctIdx + 1 + Math.floor(rng() * 2)) % 3;
      } else if (rule === 1 && stageAge < CONFIG.doorSwapMs && stageAge > 900) {
        // Wait briefly near mid-court right before doors swap so bots react naturally
        steerTo(bot, { x: 6 + (bot.color - 2.5) * 0.5, y: 3.6 }, now, 0.25);
        continue;
      }

      const doorX = [3, 6, 9][Math.max(0, chosenIdx)];
      const xDiff = Math.abs(bot.x - doorX);
      const target = xDiff > 0.55 ? { x: doorX, y: Math.min(bot.y, 3.2) } : { x: doorX, y: 1.1 };
      steerTo(bot, target, now, 0.1);
      if (bot.feedback?.kind === 'correctDoor' && now - bot.feedback.at < 200) {
        maybeReact(room, bot, now, bot.doorStage);
      }
    }
  }
}
