import { expect, it } from 'vitest';
import { CONFIG, fallsThrough, scheduleTiles, seeded } from '../packages/shared/src/index';

it('schedules every plate once for each Skyfall rule', () => {
  const edge = scheduleTiles(1000, 0, seeded(707));
  const middle = scheduleTiles(1000, 1, seeded(707));
  for (const tiles of [edge, middle]) {
    expect(new Set(tiles.map((t) => t.x + CONFIG.cols * t.y)).size).toBe(96);
    expect(tiles[0].fallsAt).toBe(4500);
    expect(tiles[95].fallsAt).toBe(44000);
  }
  expect(edge.slice(0, 36).every((t) => t.x === 0 || t.y === 0 || t.x === 11 || t.y === 7)).toBe(
    true,
  );
  expect(middle.slice(0, 4).every((t) => Math.hypot(t.x - 5.5, t.y - 3.5) < 1)).toBe(true);
});

it('honors grace and never extends a fuse or arms a plate mid-dash', () => {
  const tile = { x: 6, y: 4, fallsAt: 42000 };
  fallsThrough(tile, 3499, 0, false);
  fallsThrough(tile, 3500, 0, true);
  expect(tile.fallsAt).toBe(42000);
  fallsThrough(tile, 3501, 0, false);
  expect(fallsThrough(tile, 5150, 0, false)).toBe(false);
  expect(tile.fallsAt).toBe(5151);
  expect(fallsThrough(tile, 5151, 0, true)).toBe(false);
  expect(fallsThrough(tile, 5151, 0, false)).toBe(true);
});
