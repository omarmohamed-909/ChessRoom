import type { Point } from '@chaos/shared';

// Never ease through a respawn, a door teleport or a large network correction.
export function reconcileMotion(position: Point, target: Point, reset: boolean) {
  const x = target.x - position.x;
  const y = target.y - position.y;
  if (reset || Math.hypot(x, y) >= 0.9)
    return { position: target, correction: { x: 0, y: 0 } };
  return { position, correction: { x, y } };
}

export function applyCorrection(position: Point, correction: Point, dt: number) {
  const fraction = 1 - Math.exp(-dt / 0.075);
  position.x += correction.x * fraction;
  position.y += correction.y * fraction;
  correction.x *= 1 - fraction;
  correction.y *= 1 - fraction;
}
