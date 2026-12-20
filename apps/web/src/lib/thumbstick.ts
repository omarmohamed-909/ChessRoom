import type { Point } from '@chaos/shared';

export function beginStick(center: Point, touch: Point, size: number) {
  const distance = Math.hypot(touch.x - center.x, touch.y - center.y);
  // Preserve directional taps on the arrow ring. Elsewhere, start at rest
  // under the thumb, including when it lands just outside the circle.
  const onRing = distance >= size * 0.24 && distance <= size / 2;
  return {
    center,
    origin: onRing ? center : touch,
    travel: Math.min(22, size * 0.24),
  };
}

export function steerStick(stick: ReturnType<typeof beginStick>, touch: Point) {
  const dx = touch.x - stick.origin.x;
  const dy = touch.y - stick.origin.y;
  const distance = Math.hypot(dx, dy);
  const { travel } = stick;
  if (distance <= 3) return { x: 0, y: 0 };
  const x = dx / distance, y = dy / distance;
  // Only the last thumb-radius of a long swipe matters on reversal.
  if (distance > travel) {
    stick.origin = { x: touch.x - x * travel, y: touch.y - y * travel };
  }
  const strength = Math.min(1, (distance - 3) / (travel * 0.85 - 3));
  return { x: x * strength, y: y * strength };
}
