import type { PublicPlayer, Snapshot } from '@chaos/shared';

export const BLAST_LIVE_MS = 550;
export const BLAST_FLIGHT_MS = 680;
export const PLUME_MS = 940;
export const MAX_PUFFS = 24;

// Indexed by time left, so a pass never restarts the tick pattern. Ignore
// duplicate/older samples and skip missed clicks after a tab or connection stalls.
const clicks = [
  8000, 7200, 6400, 5600, 5000, 4400, 3800, 3300, 2800, 2400, 2000, 1670, 1380, 1120, 890, 690, 510,
  350, 210, 90,
];
const smoke = [0x50425c, 0x76617a, 0x433754, 0x978498];
export function fuseTicker() {
  let deadline = -1,
    played = -1;
  return (endsAt: number, now: number) => {
    if (endsAt !== deadline) {
      deadline = endsAt;
      played = -1;
    }
    const left = endsAt - now;
    if (left <= 0 || left > clicks[0]) return;
    let i = played;
    while (i + 1 < clicks.length && left <= clicks[i + 1]) i++;
    if (i === played) return;
    played = i;
    if (clicks[i] - left <= 105) return left <= 2000 ? 'fuseFast' : 'fuseTick';
  };
}

// One ballistic launch driven by the recorded exit velocity, with a sideways
// kick away from the fuse. Keep edge hits visible by directing them inwards.
export function blastFlight(p: PublicPlayer, bomb: Snapshot['bomb'], now: number) {
  if (p.alive || !bomb?.blastAt || bomb.blastColor !== p.color) return null;
  const age = now - bomb.blastAt;
  if (age < 0 || age >= BLAST_FLIGHT_MS) return null;
  const t = age / 1000;
  const side = p.x < 2 ? 1 : p.x > 10 ? -1 : p.color % 2 === 0 ? -1 : 1;
  const vx = side * 3.25 + Math.max(-1.25, Math.min(1.25, (p.push?.x ?? 0) * 0.28));
  const vz = p.y < 2 ? 2 : p.y > 6 ? -1.8 : (p.push?.y ?? 0) * 0.22;
  return { x: p.x + vx * t, y: p.y + vz * t, height: 10 * t - 16 * t * t, spin: side * t * 10.5 };
}

type Puff = (x: number, height: number, width: number, size: number, tint: number) => void;
// A deterministic burst for the live scene, replay and Canvas fallback.
// Draw cool smoke first, then the orange flame envelope and its yellow core.
export function samplePlume(age: number, lite: boolean, emit: Puff) {
  if (age < 0 || age >= PLUME_MS) return;
  const n = lite ? 3 : 8;
  for (let i = 0; i < n; i++) {
    const t = (age - 65 - (i % 3) * 36) / 760;
    if (t < 0 || t >= 1) continue;
    const dir = i % 2 ? -1 : 1;
    const spread = 0.35 + 0.16 * (i % 5);
    const size = (0.48 + 0.62 * Math.sin(t * Math.PI)) * Math.min(1, 4 * t, 4 * (1 - t));
    emit(
      dir * (0.18 + t * spread) + 0.12 * Math.sin(i * 4 + t * 7),
      0.38 + t * (1.35 + 0.3 * (i % 4)),
      size,
      size * 1.05,
      smoke[i % 4],
    );
  }
  for (let i = 0; i < n; i++) {
    const t = (age - (i % 4) * 23) / (470 + 50 * (i % 3));
    if (t < 0 || t >= 1) continue;
    const x = (i % 2 ? -1 : 1) * (0.06 + 0.27 * (i % 4)) * Math.min(1, t * 3);
    const height = 0.58 + t * (1.32 - 0.24 * (i % 4));
    const r = (0.96 + 0.55 * Math.sin(t * Math.PI)) * Math.pow(1 - t, 0.58);
    emit(x, height, r, r * (1.55 + 0.46 * t), i % 2 ? 0xff4b20 : 0xff7821);
    emit(0.9 * x, height - 0.14, r * 0.66, r * 1.06, t < 0.26 ? 0xfff6be : 0xffd34f);
  }
}
