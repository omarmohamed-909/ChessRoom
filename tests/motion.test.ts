import { expect, it } from 'vitest';
import { applyCorrection, heldSeconds, reconcileMotion } from '../apps/web/src/lib/motion';
import { advancePosition, CONFIG } from '../packages/shared/src/index';

it('corrects jitter at the same rate across frame rates without damping new input', () => {
  for (const fps of [30, 60, 120]) {
    const motion = reconcileMotion({ x: 3, y: 3 }, { x: 3, y: 3.3 }, false);
    for (let i = 0; i < fps / 5; i++) {
      applyCorrection(motion.position, motion.correction, 1 / fps);
      motion.position = advancePosition(motion.position, { x: 1, y: 0 }, 1 / fps);
      if (!i) expect(motion.position.y).toBeLessThan(3.15);
    }
    expect(motion.position.x).toBeCloseTo(3 + CONFIG.speed / 5);
    expect(motion.position.y).toBeCloseTo(3.279, 3);
  }
});

it('replaces stale corrections and snaps on phase changes and teleports', () => {
  const origin = { x: 3, y: 3 };
  for (const [target, reset] of [[{ x: 3.1, y: 3 }, true], [{ x: 6, y: 1 }, false]] as const) {
    expect(reconcileMotion(origin, target, reset)).toEqual({
      position: target, correction: { x: 0, y: 0 },
    });
  }
});

it('replays slow refreshes and rapid turns only within the latest input window', () => {
  expect(heldSeconds(900, 990, 1000)).toBeCloseTo(0.09);
  expect(heldSeconds(990, 1000, 1000)).toBeCloseTo(0.01);
  expect(heldSeconds(0, 500, 1000)).toBe(0);
  expect(heldSeconds(500, 1000, 1000)).toBe(CONFIG.inputTtl / 1000);
});

it('keeps moving through late corrections and settles after release', () => {
  for (const dt of [1 / 120, 1 / 60, 1 / 30, 0.08]) {
    const move = { x: -0.6, y: 0.8 };
    const motion = reconcileMotion({ x: 3, y: 3 }, { x: 3.36, y: 2.52 }, false);
    applyCorrection(motion.position, motion.correction, dt, move);
    const next = advancePosition(motion.position, move, dt);
    expect(next.x).toBeLessThan(3);
    expect(next.y).toBeGreaterThan(3);
    for (let i = 0; i < 1 / dt; i++)
      applyCorrection(next, motion.correction, dt, { x: 0, y: 0 });
    expect(next.x).toBeCloseTo(3.36 + move.x * CONFIG.speed * dt, 4);
    expect(next.y).toBeCloseTo(2.52 + move.y * CONFIG.speed * dt, 4);
  }
});
