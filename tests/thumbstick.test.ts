import { expect, it } from 'vitest';
import { beginStick, steerStick } from '../apps/web/src/lib/thumbstick';

const center = { x: 60, y: 300 };

it.each([66, 85, 102])('reverses a long swipe with a short thumb movement on a %i px pad', (size) => {
  const stick = beginStick(center, center, size);
  expect(steerStick(stick, { x: 62, y: 301 })).toEqual({ x: 0, y: 0 });
  expect(steerStick(stick, { x: 165, y: 300 }).x).toBe(1);
  expect(steerStick(stick, { x: 140, y: 300 }).x).toBeLessThanOrEqual(0);
  expect(steerStick(stick, { x: 123, y: 300 }).x).toBe(-1);
});

it('starts at rest outside the ring and keeps diagonal steering at normal speed', () => {
  const start = { x: 64, y: 245 };
  const stick = beginStick(center, start, 85);
  expect(steerStick(stick, start)).toEqual({ x: 0, y: 0 });
  const small = steerStick(stick, { x: 71, y: 245 });
  expect(small.x).toBeGreaterThan(0);
  expect(small.x).toBeLessThan(1);
  const diagonal = steerStick(stick, { x: 104, y: 205 });
  expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(1);
  expect(diagonal.x).toBeCloseTo(-diagonal.y);
});

it('keeps immediate directional taps available on the ring', () => {
  const press = { x: 60, y: 330 };
  expect(steerStick(beginStick(center, press, 85), press)).toEqual({ x: 0, y: 1 });
});
