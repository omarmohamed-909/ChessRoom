import { expect, it } from 'vitest';
import {
  arenaRatio,
  frameBudget,
  frameGate,
  limitedPhone,
  mobileFramePacer,
} from '../apps/web/src/components/renderQuality';

it.each([60, 90, 120, 144])(
  'caps rendering on a %i Hz phone without slowing input or accumulating work',
  (hz) => {
    const due = mobileFramePacer();
    const frames = (lite: boolean, start: number) =>
      Array.from({ length: hz }, (_, i) => due(start + (i * 1000) / hz, lite)).filter(Boolean)
        .length;
    expect(frames(true, 0)).toBe(30);
    expect(frames(false, 1000)).toBe(60);
    expect(frames(true, 60000)).toBe(30);
  },
);
import type { WebGLRenderer } from 'three';

it('limits only touch devices with a positive low memory or CPU hint', () => {
  expect(limitedPhone(true, 4)).toBe(true);
  expect(limitedPhone(true, 8, 2)).toBe(true);
  expect(limitedPhone(true, 8, 8)).toBe(false);
  expect(limitedPhone(true, 0)).toBe(false);
  expect(limitedPhone(false, 2, 2)).toBe(false);
});

it('bounds buffer size without supersampling a low resolution display', () => {
  expect(arenaRatio(625, 3, true, false)).toBe(1);
  expect(arenaRatio(625, 3, false, false)).toBe(1.5);
  expect(arenaRatio(1000, 3, true, false)).toBe(0.8);
  expect(arenaRatio(1000, 3, false, true)).toBe(0.48);
  expect(arenaRatio(500, 0.9, true, false)).toBe(0.9);
});

it('requires sustained slow rendering and recovers only after sustained headroom', () => {
  const budget = frameBudget();
  const frames = (count: number, ms: number) => {
    let lite = false;
    for (let i = 0; i < count; i++) lite = budget.sample(ms);
    return lite;
  };
  expect(frames(20, 50)).toBe(false);
  expect(budget.sample(3000)).toBe(false);
  expect(frames(20, 50)).toBe(false);
  expect(frames(20, 50)).toBe(true);
  expect(frames(500, 20)).toBe(true);
  expect(frames(7 * 63, 16)).toBe(true);
  expect(frames(63, 16)).toBe(false);
});

it('does not pile up GPU work or leak fences across a forced phase change', () => {
  const controller = new AbortController();
  const released: number[] = [];
  let next = 0,
    busy = true;
  const gl = {
    TIMEOUT_EXPIRED: 1,
    fenceSync: () => ++next,
    clientWaitSync: () => Number(busy),
    deleteSync: (id: number) => released.push(id),
    flush() {},
  };
  const gate = frameGate({ getContext: () => gl } as unknown as WebGLRenderer, controller.signal);
  expect(gate.busy()).toBe(false);
  gate.submitted();
  expect(gate.busy()).toBe(true);
  gate.submitted();
  expect(released).toEqual([1]);
  busy = false;
  expect(gate.busy()).toBe(false);
  gate.submitted();
  controller.abort();
  expect(released).toEqual([1, 2, 3]);
});
