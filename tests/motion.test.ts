import { expect, it } from 'vitest';
import { applyCorrection, reconcileMotion } from '../apps/web/src/lib/motion';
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
