import { expect, it } from 'vitest';
import { broadcastSchedule } from '../apps/server/src/broadcast';

it('spreads 20 rooms across ticks without changing active or idle delivery rates', () => {
  const schedule = broadcastSchedule<number>(15);
  const active = Array<number>(20).fill(0);
  const idle = Array<number>(20).fill(0);
  active.forEach((_, i) => schedule.add(i));
  for (let i = 0; i < 60; i++) {
    const { group, heartbeat, gapMs } = schedule.next(i * 33);
    expect(gapMs).toBe(i < 2 ? 0 : 66);
    expect(group.size).toBe(10);
    for (const room of group) {
      active[room]++;
      if (heartbeat) idle[room]++;
    }
  }
  expect(active).toEqual(Array(20).fill(30));
  expect(idle).toEqual(Array(20).fill(2));
});

it('never skips or double-sends a surviving room when another leaves mid-period', () => {
  const schedule = broadcastSchedule<string>(15);
  for (const id of ['a', 'b', 'c']) schedule.add(id);
  expect([...schedule.next().group]).toEqual(['a', 'c']);
  schedule.remove('a');
  schedule.add('d');
  expect([...schedule.next().group]).toEqual(['b']);
  expect([...schedule.next().group]).toEqual(['c', 'd']);
});
