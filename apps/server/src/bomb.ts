import {
  BOMB_FUSES,
  BOMB_LOCK_MS,
  PUSH_BODY_RADIUS,
  confineBomb,
  oneTeamLeft,
  seeded,
  type Player,
  type Room,
} from '../../../packages/shared/src/index.js';
import { solveContacts, spawnCircle } from './contactPhysics.js';

// Private per-room contact mask keyed by stable seat colors, not Jolt's reusable slots.
const touching = new WeakMap<Room, number>();
function participants(room: Room) {
  return room.players.filter((p) => p.playing && p.eligible && p.alive);
}

function deal(room: Room, players: Player[], now: number) {
  const rng = seeded(room.seed + room.round * 97 + players.length * 131);
  const holder = players[Math.floor(rng() * players.length)];
  touching.set(room, 0);
  room.bomb = { holder: holder?.color ?? -1, passedAt: 0 };
  room.endsAt = now + BOMB_FUSES[room.vote!.selected];
}

export function startBomb(room: Room, now: number) {
  spawnCircle(room);
  deal(room, participants(room), now);
}

export function stepBomb(room: Room, now: number, dt: number) {
  const players = participants(room);
  if (players.length <= 1 || (room.teamSize && oneTeamLeft(players))) {
    room.bomb!.holder = -1;
    return true;
  }
  const bomb = room.bomb!;
  const index = players.findIndex((p) => p.color === bomb.holder);
  if (index < 0) {
    // Forfeit during a reconnect window must not leave the fuse ownerless.
    deal(room, players, now);
    return false;
  }
  const holder = players[index];
  // The deadline wins over a contact on the same tick. A pass never buys more time.
  if (now >= room.endsAt) {
    holder.alive = false;
    holder.eliminatedAt = room.endsAt;
    holder.dashUntil = 0;
    const survivors = players.filter((p) => p !== holder);
    const over = survivors.length <= 1 || (!!room.teamSize && oneTeamLeft(survivors));
    if (!over) deal(room, survivors, now);
    else bomb.holder = -1;
    room.bomb!.blastColor = holder.color;
    room.bomb!.blastAt = now;
    return over;
  }
  const { slots, contacts } = solveContacts(room, players, now, dt);
  for (let i = 0; i < players.length; i++) {
    const p = players[i],
      motion = p.push!,
      body = slots[i].body;
    const pos = body.GetPosition();
    p.x = pos.GetX();
    p.y = pos.GetZ();
    const v = body.GetLinearVelocity();
    motion.x = Math.round(v.GetX() * 100) / 100;
    motion.y = Math.round(v.GetZ() * 100) / 100;
    confineBomb(p, motion);
    if (contacts[i] && p.dashSteppedAt !== undefined) {
      p.dashUntil = 0;
      delete p.dashSteppedAt;
    }
  }
  function neighbors(i: number) {
    let mask = 0;
    for (let j = 0; j < players.length; j++)
      if (contacts[i] & (1 << j)) mask |= 1 << players[j].color;
    return mask;
  }
  let mask = neighbors(index);
  const prior = touching.get(room) ?? 0;
  const fresh = mask & ~prior;
  // The solver may separate two touching spheres by a few millimeters.
  // Require a visible gap before the same pair can tag again.
  for (const p of players) {
    if (
      prior & (1 << p.color) &&
      Math.hypot(p.x - holder.x, p.y - holder.y) < PUSH_BODY_RADIUS * 2 + 0.12
    )
      mask |= 1 << p.color;
  }
  touching.set(room, mask);
  if (!fresh || (bomb.passedAt && now - bomb.passedAt < BOMB_LOCK_MS)) return false;
  // Simultaneous touches resolve once in stable room order.
  const targetIndex = players.findIndex((p) => fresh & (1 << p.color));
  const target = players[targetIndex];
  holder.roundValue++;
  holder.push!.hitAt = target.push!.hitAt = now;
  bomb.holder = target.color;
  bomb.passedAt = now;
  touching.set(room, neighbors(targetIndex));
  return false;
}
