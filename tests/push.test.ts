import { expect, it } from 'vitest';
import { FALL_MS, finishClip, playbackAt, pushFall } from '../apps/web/src/components/pushPlayback';
import {
  createRoom,
  startMatch,
  closeVote,
  beginRound,
  step,
  dash,
  beginVote,
} from '../apps/server/src/engine';
import {
  CONFIG,
  PUSH_DURATION,
  makePlayer,
  pushRadius,
  snapshot,
  type Room,
} from '../packages/shared/src/index';

function match(rule: 0 | 1 = 0, count = 2) {
  const room = createRoom('PUSHXX', 'p0', 'P0', 'classic', 0);
  room.playlist = ['push'];
  for (let i = 1; i < count; i++) room.players.push(makePlayer('p' + i, 'P' + i, i, 'classic', 0));
  room.players.forEach((p) => (p.ready = true));
  startMatch(room, 0);
  closeVote(room, 8000);
  room.vote!.selected = rule;
  beginRound(room, 10000);
  return room;
}

function tick(r: Room, i: number) {
  step(r, 10000 + Math.round((i * 1000) / 30), 1 / 30);
}

it('spawns six separated seats facing the center and removes velocity before the next vote', () => {
  const room = match(0, 6);
  expect(room.endsAt).toBe(10000 + PUSH_DURATION);
  for (const p of room.players) {
    expect(Math.hypot(p.x - 6, p.y - 4)).toBeCloseTo(2.28);
    expect((p.x - 6) * p.faceX + (p.y - 4) * p.faceY).toBeLessThan(0);
    for (const q of room.players)
      if (q !== p) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(1);
  }
  beginVote(room, 20000);
  expect(room.players.every((p) => !p.push)).toBe(true);
});

it.each([0, 1] as const)(
  'transfers a real dash through Jolt under rule %i and ranks by survival',
  (rule) => {
    const room = match(rule);
    const [a, b] = room.players;
    a.x = 6;
    b.x = 7.3;
    dash(room, a, 10000);
    const before = snapshot(room, 10000);
    tick(room, 1);
    tick(room, 2);
    expect(b.push!.x).toBeCloseTo(rule === 0 ? 9.6 : 7.4, 1);
    expect(before.players[1].push!.x).toBe(0);
    expect(b.push!.hitAt).toBeGreaterThan(10000);
    expect(b.push!.by).toBe(a.color);
    expect(a.dashUntil).toBe(0);
    expect(() => dash(room, a, 10100)).toThrow('DASH_COOLDOWN');
    for (let i = 3; i <= 35; i++) tick(room, i);
    expect(room.phase).toBe('roundResults');
    expect(b.alive).toBe(false);
    expect(room.history[0].standings[0]).toMatchObject({ id: a.id, rank: 1, points: 5 });
    expect(b.rank).toBe(2);
    expect(room.history[0].standings.map((p) => p.knockouts)).toEqual([1, 0]);
    expect(room.history[0].standings[0].value).toBe(b.eliminatedAt! - 10000);
    expect(() => dash(room, b, 11200)).toThrow('CANNOT_DASH');
  },
);

it('keeps simultaneous rooms independent, including idle seats in a smaller room', () => {
  const crowded = match(0, 6),
    duel = match(1);
  const original = snapshot(duel, 10000);
  for (const p of crowded.players) dash(crowded, p, 10000);
  for (let i = 1; i <= 60; i++) {
    tick(crowded, i);
    tick(duel, i);
  }
  duel.players.forEach((p, i) => {
    expect(p.x).toBeCloseTo(original.players[i].x);
    expect(p.y).toBeCloseTo(original.players[i].y);
    expect(p.push).toEqual({ x: 0, y: 0, hitAt: 0 });
  });
});

it('treats simultaneous exits equally and never lets a dash jump the edge', () => {
  const room = match();
  for (const p of room.players) {
    p.x = 6 - Math.sign(p.faceX) * 3.68;
    p.faceX = -p.faceX;
    dash(room, p, 10000);
  }
  tick(room, 1);
  expect(room.players.map((p) => p.alive)).toEqual([false, false]);
  expect(room.players.map((p) => p.rank)).toEqual([1, 1]);
  expect(room.players.map((p) => p.roundValue)).toEqual([0, 0]);
});

it('ranks the survivor above a player eliminated on the time limit', () => {
  const room = match();
  room.players[1].x = 6;
  step(room, room.endsAt, 1 / 30);
  expect(room.players.map((p) => p.rank)).toEqual([2, 1]);
  expect(room.history[0].standings.map((p) => p.value)).toEqual([PUSH_DURATION, PUSH_DURATION]);
});

it('does not credit the last contact after the target stops or dashes away', () => {
  for (const recovery of ['stop', 'dash']) {
    const room = match();
    const [a, b] = room.players;
    a.x = 6;
    b.x = 7.3;
    dash(room, a, 10000);
    tick(room, 1);
    tick(room, 2);
    expect(b.push!.by).toBe(a.color);
    if (recovery === 'stop') b.push!.x = 0;
    else {
      b.faceX = 1;
      dash(room, b, 10070);
    }
    tick(room, 3);
    expect(b.push!.by).toBeUndefined();
    b.x = 10;
    tick(room, 4);
    expect(a.roundValue).toBe(0);
  }
});

it('replays a decisive push at half speed, then tumbles off the rim without touching live state', () => {
  const room = match();
  const [a, b] = room.players;
  a.x = 6.5;
  b.x = 8;
  dash(room, a, 10000);
  const history = [snapshot(room, 10000)];
  for (let i = 1; i <= 30 && room.phase === 'playing'; i++) {
    tick(room, i);
    if (i % 2 === 0 && room.phase === 'playing')
      history.push(snapshot(room, 10000 + Math.round((i * 1000) / 30)));
  }
  expect(room.phase).toBe('roundResults');
  const result = snapshot(room, room.phaseStartedAt);
  const clip = finishClip(history, result)!;
  expect(clip.attacker?.id).toBe(a.id);
  const withEarlierGap = [{ ...history[0], serverTime: 9500 }, ...history];
  expect(finishClip(withEarlierGap, result)?.attacker?.id).toBe(a.id);
  expect(clip.victim.id).toBe(b.id);
  const first = playbackAt(clip, 60);
  expect(first.serverNow).toBe(clip.start + 30);
  expect(first.state.players[0].x).toBeGreaterThan(6.5);
  expect(first.state.players[1].alive).toBe(true);
  const exit = playbackAt(clip, clip.duration - FALL_MS);
  expect(exit.state.players[1].alive).toBe(false);
  expect(pushFall(b, 300).x).toBeGreaterThan(b.x);
  expect(pushFall(b, 300).height).toBeLessThan(0);
  expect(result.phase).toBe('roundResults');
  expect(history[0].players[0].x).toBe(6.5);
  expect(finishClip([], result)).toBeNull();
  expect(finishClip([history.at(-1)!], result)?.attacker).toBeUndefined();
  expect(finishClip(history, { ...result, round: 2 })).toBeNull();
});

it('honors stale input and slows braking on ice', () => {
  const dry = match(),
    ice = match(1);
  for (const room of [dry, ice]) {
    const p = room.players[0];
    p.input = { x: 1, y: 0, seq: 1 };
    p.inputAt = 10000;
    for (let i = 1; i <= 7; i++) tick(room, i);
    p.push!.x = 3;
    tick(room, 8);
    expect(p.push!.x).toBeLessThan(3);
  }
  expect(ice.players[0].push!.x).toBeGreaterThan(dry.players[0].push!.x);
  expect(pushRadius(PUSH_DURATION)).toBeLessThan(0.43);
});

it('starts single-game practice against one bot and supports rematch', () => {
  const room = createRoom('PUSHXX', 'solo', 'solo', 'classic', 0, true);
  room.playlist = ['push'];
  startMatch(room, 0);
  expect(room.players.filter((p) => p.bot)).toHaveLength(1);
  closeVote(room, 8000);
  beginRound(room, 10000);
  for (let i = 1; i <= (PUSH_DURATION * CONFIG.tickRate) / 1000 && room.phase === 'playing'; i++)
    tick(room, i);
  expect(room.phase).toBe('roundResults');
  expect(room.players[1].lastSeq).toBeGreaterThan(0);
  step(room, room.endsAt, 0);
  expect(room.phase).toBe('finished');
  startMatch(room, 50000);
  expect(room.players).toHaveLength(2);
});
