import { CONFIG, type Point } from '@chaos/shared';

// Never ease through a respawn, a door teleport or a large network correction.
export function reconcileMotion(position: Point, target: Point, reset: boolean) {
  const x = target.x - position.x;
  const y = target.y - position.y;
  if (reset || Math.hypot(x, y) >= 0.9)
    return { position: target, correction: { x: 0, y: 0 } };
  return { position, correction: { x, y } };
}

// Keep the time between refreshes even when a slow frame spans several ticks.
// Only replay the most recent input window if acknowledgements stall.
export function heldSeconds(start: number, end: number, now: number) {
  return Math.max(0, end - Math.max(start, now - CONFIG.inputTtl)) / 1000;
}

export function applyCorrection(position: Point, correction: Point, dt: number, move?: Point) {
  const fraction = 1 - Math.exp(-dt / 0.075);
  let dx = correction.x * fraction;
  let dy = correction.y * fraction;
  if (move && (move.x || move.y)) {
    // A late snapshot must not briefly reverse a held direction. Defer the
    // excess along that axis, keeping lateral correction and release responsive.
    const lengthSq = move.x ** 2 + move.y ** 2;
    const along = (dx * move.x + dy * move.y) / lengthSq;
    const deferred = Math.min(0, along + CONFIG.speed * dt * 0.5);
    dx -= move.x * deferred;
    dy -= move.y * deferred;
  }
  position.x += dx;
  position.y += dy;
  correction.x -= dx;
  correction.y -= dy;
}
