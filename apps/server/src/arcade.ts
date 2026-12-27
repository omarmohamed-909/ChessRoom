import {
  BEAM_HALF_GAP,
  BRIDGE_HALF_WIDTH,
  COIN_SLOTS,
  CONFIG,
  ICE_RADIUS,
  RACE_GATES,
  RACE_LAPS,
  icePad,
  laserField,
  meteorField,
  oneTeamLeft,
  raceBridge,
  raceSaw,
  confineBomb,
  sameTeam,
  type Room,
  type Player,
} from '../../../packages/shared/src/index.js';
import { solveContacts, spawnCircle } from './contactPhysics.js';

const refill = new WeakMap<Room, number[]>();
const spentDash = new WeakMap<Player, number>();

export function startArcade(room: Room) {
  const live = room.players.filter((p) => p.playing && p.eligible);
  if (room.game === 'ice') spawnCircle(room);
  if (room.game === 'meteors') room.stormSeed = (room.seed + room.round * 117) & 65535;
  if (room.game === 'coins') {
    room.coins = (1 << COIN_SLOTS.length) - 1;
    refill.set(
      room,
      COIN_SLOTS.map(() => 0),
    );
  }
  for (const [i, p] of live.entries()) {
    p.trapUntil = 0;
    spentDash.delete(p);
    if (room.game === 'racing') {
      p.x = 0.65;
      p.y = 4 + (i - (live.length - 1) / 2) * 0.82;
      p.faceX = 1;
      p.faceY = 0;
    }
  }
}

function heist(room: Room, now: number, live: Player[], rule: number) {
  const timers = refill.get(room)!;
  let coins = room.coins!;
  for (let i = 0; i < COIN_SLOTS.length; i++) {
    const bit = 1 << i;
    if (!(coins & bit) && now < timers[i]) continue;
    coins |= bit;
    const slot = COIN_SLOTS[i];
    let closest: Player | undefined,
      best = 0.5;
    for (const p of live) {
      const d = Math.hypot(p.x - slot.x, p.y - slot.y);
      if (d < best) {
        best = d;
        closest = p;
      }
    }
    if (!closest) continue;
    coins &= ~bit;
    timers[i] = now + (rule ? 4600 : 2600);
    closest.roundValue++;
    closest.feedback = { kind: 'coin', at: now, value: 1 };
  }
  room.coins = coins;
  for (const p of live) {
    if (now >= p.dashUntil || spentDash.get(p) === p.dashUntil || now < p.trapUntil) continue;
    const other = live.find(
      (q) =>
        q !== p &&
        !sameTeam(p, q) &&
        q.roundValue > 0 &&
        now >= q.trapUntil &&
        Math.hypot(p.x - q.x, p.y - q.y) < 0.87,
    );
    if (!other) continue;
    const take = Math.min(other.roundValue, rule ? 2 : 1);
    p.roundValue += take;
    other.roundValue -= take;
    other.trapUntil = now + 1200;
    spentDash.set(p, p.dashUntil);
    p.feedback = { kind: 'steal', at: now, value: take };
    other.feedback = { kind: 'robbed', at: now, value: take };
  }
}

function race(p: Player, now: number, elapsed: number, dt: number, rule: number) {
  const stage = p.roundValue % 3;
  let hazard = Math.hypot(p.x - 6, p.y - raceSaw(elapsed)) < 0.63;
  for (const [i, x] of RACE_GATES.entries()) {
    if (Math.abs(p.x - x) > BRIDGE_HALF_WIDTH) continue;
    const bridge = raceBridge(elapsed, rule, i);
    const prev = raceBridge(elapsed - dt * 1000, rule, i);
    if (Math.abs(p.y - prev.y) <= prev.half) p.y += bridge.y - prev.y;
    if (Math.abs(p.y - bridge.y) > bridge.half) hazard = true;
  }
  if (hazard) {
    p.x = stage ? RACE_GATES[stage - 1] + 1.35 : 0.7;
    p.y = stage ? raceBridge(elapsed, rule, stage - 1).y : 4;
    p.dashUntil = 0;
    delete p.dashSteppedAt;
    p.trapUntil = now + 400;
    p.feedback = { kind: 'lava', at: now, value: 0 };
    return;
  }
  if (p.x < (stage === 2 ? 11.35 : RACE_GATES[stage] + BRIDGE_HALF_WIDTH)) return;
  p.roundValue++;
  p.feedback = { kind: 'checkpoint', at: now, value: p.roundValue };
  if (p.roundValue === RACE_LAPS * 3) p.finishedAt = now;
  else if (stage === 2) {
    p.x = 0.65;
    p.dashUntil = 0;
    delete p.dashSteppedAt;
  }
}

function ice(room: Room, now: number, dt: number, live: Player[], elapsed: number, rule: number) {
  const { slots } = solveContacts(room, live, now, dt);
  const pad = icePad(elapsed, rule);
  for (const [i, p] of live.entries()) {
    const body = slots[i].body;
    const pos = body.GetPosition(),
      v = body.GetLinearVelocity();
    p.x = pos.GetX();
    p.y = pos.GetZ();
    const motion = p.push!;
    if (Math.hypot(v.GetX() - motion.x, v.GetZ() - motion.y) > 1.6) {
      motion.hitAt = now;
      p.dashUntil = 0;
    }
    motion.x = Math.round(v.GetX() * 100) / 100;
    motion.y = Math.round(v.GetZ() * 100) / 100;
    confineBomb(p, motion);
    if (Math.hypot(p.x - pad.x, p.y - pad.y) <= ICE_RADIUS) {
      p.roundValue += Math.round(dt * 1000);
      if (!p.feedback || now - p.feedback.at > 2000)
        p.feedback = { kind: 'frozen', at: now, value: p.roundValue };
    }
  }
}

// Positions have already been advanced by the common movement controller,
// except for ice where Jolt solves contacts and glide together.
export function stepArcade(room: Room, now: number, dt: number) {
  const elapsed = Math.max(0, now - room.phaseStartedAt);
  const rule = room.vote!.selected;
  const live = room.players.filter((p) => p.playing && p.eligible && p.alive);
  if (room.game === 'ice') ice(room, now, dt, live, elapsed, rule);
  else if (room.game === 'coins') heist(room, now, live, rule);
  else if (room.game === 'racing') {
    for (const p of live)
      if (p.finishedAt === null && now >= p.trapUntil) race(p, now, elapsed, dt, rule);
    if (live.every((p) => p.finishedAt !== null)) return true;
  } else {
    const beams = room.game === 'laser' ? laserField(elapsed, rule) : [];
    const rocks = room.game === 'meteors' ? meteorField(elapsed, rule, room.stormSeed!) : [];
    let remaining = live.length;
    for (const p of live) {
      const hit =
        (now >= p.dashUntil &&
          beams.some(
            (b) =>
              !b.warning &&
              Math.abs((b.vertical ? p.x : p.y) - b.pos) <= 0.26 &&
              Math.abs((b.vertical ? p.y : p.x) - b.gap) > BEAM_HALF_GAP - CONFIG.radius,
          )) ||
        rocks.some((m) => m.hot && Math.hypot(m.x - p.x, m.y - p.y) <= m.radius);
      if (hit) {
        p.alive = false;
        p.eliminatedAt = Math.min(now, room.endsAt);
        p.feedback = { kind: 'scorched', at: now, value: 0 };
        remaining--;
      }
    }
    if (remaining <= (room.training ? 0 : 1)) return true;
    if (room.teamSize && remaining <= room.teamSize && oneTeamLeft(live.filter((p) => p.alive)))
      return true;
  }
  return now >= room.endsAt;
}

export function raceScore(p: Player, start: number) {
  return (
    p.roundValue * 100000 +
    (p.finishedAt !== null ? 50000 - (p.finishedAt - start) : Math.round(p.x * 100))
  );
}
