import { pushRadius, type Room } from '../../../packages/shared/src/index.js';
import { solveContacts } from './contactPhysics.js';

export function stepPush(room: Room, now: number, seconds: number) {
  const live = room.players.filter((p) => p.playing && p.eligible && p.alive);
  if (live.length < 2) return live.length;
  const { slots, contacts } = solveContacts(room, live, now, seconds);
  const edge = pushRadius(now - room.phaseStartedAt);
  let remaining = live.length;
  for (let i = 0; i < live.length; i++) {
    const p = live[i],
      motion = p.push!,
      body = slots[i].body;
    const pos = body.GetPosition();
    p.x = pos.GetX();
    p.y = pos.GetZ();
    const v = body.GetLinearVelocity();
    const vx = v.GetX(),
      vy = v.GetZ();
    if (Math.hypot(vx - motion.x, vy - motion.y) > 1.6) {
      motion.hitAt = now;
      delete motion.by;
      // Only count a player's approach along the collision normal, not the
      // rebound of someone dashing into a stationary opponent.
      let best = 0.5;
      for (let j = 0; j < live.length; j++) {
        if (!(contacts[i] & (1 << j))) continue;
        const other = slots[j],
          posB = other.body.GetPosition();
        const dx = p.x - posB.GetX(),
          dy = p.y - posB.GetZ();
        const dist = Math.hypot(dx, dy) || 1;
        const approach = (other.vx * dx + other.vy * dy) / dist;
        const impulse = ((vx - motion.x) * dx + (vy - motion.y) * dy) / dist;
        if (approach > best && impulse > 1.4 && vx * dx + vy * dy > 0) {
          best = approach;
          motion.by = live[j].color;
        }
      }
      p.dashUntil = 0;
      delete p.dashSteppedAt;
    }
    motion.x = Math.round(vx * 100) / 100;
    motion.y = Math.round(vy * 100) / 100;
    if (motion.by !== undefined && (now - motion.hitAt > 900 || Math.hypot(vx, vy) < 0.5))
      delete motion.by;
    if (Math.hypot(p.x - 6, p.y - 4) > edge) {
      // A hit can travel through the center. Check outward motion only at the rim.
      if ((p.x - 6) * vx + (p.y - 4) * vy <= 0) delete motion.by;
      const attacker =
        motion.by === undefined ? undefined : room.players.find((q) => q.color === motion.by);
      if (attacker) attacker.roundValue++;
      p.alive = false;
      p.eliminatedAt = Math.min(now, room.endsAt);
      p.dashUntil = 0;
      remaining--;
    }
  }
  return remaining;
}
