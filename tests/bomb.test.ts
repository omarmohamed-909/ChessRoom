import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import {
  blastFlight,
  BLAST_FLIGHT_MS,
  BLAST_LIVE_MS,
  fuseTicker,
  MAX_PUFFS,
  PLUME_MS,
  samplePlume,
} from '../apps/web/src/components/bombEffects';
import { finishClip, playbackAt } from '../apps/web/src/components/pushPlayback';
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
  BOMB_FUSES,
  CONFIG,
  CLASSIC_GAMES,
  commandSchema,
  inputSchema,
  makePlayer,
  snapshot,
  type Room,
} from '../packages/shared/src/index';

function game(n = 2, rule: 0 | 1 = 0) {
  const room = createRoom('BOMBXX', 'host', 'Host', 'classic', 0, n === 1);
  room.playlist = ['bomb'];
  for (let i = 1; i < n; i++) room.players.push(makePlayer('p' + i, 'P' + i, i, 'classic', 0));
  for (const p of room.players) p.ready = true;
  startMatch(room, 0);
  room.seed = 1701;
  closeVote(room, 8000);
  room.vote!.selected = rule;
  beginRound(room, 10000);
  return room;
}
function tick(room: Room, ms: number) {
  step(room, 10000 + ms, 1 / 30);
}

it.each([0, 1] as const)(
  'accelerates a single series of clicks for fuse %i, ignoring duplicated and stale frames',
  (rule) => {
    const click = fuseTicker();
    const end = BOMB_FUSES[rule];
    const times: number[] = [];
    for (let now = 0; now <= end; now += 10) {
      const sound = click(end, now);
      if (sound) times.push(now);
      expect(click(end, now)).toBeUndefined();
      expect(click(end, now - 30)).toBeUndefined();
    }
    const gaps = times.slice(1).map((t, i) => t - times[i]);
    expect(gaps.length).toBeGreaterThan(10);
    expect(gaps).toEqual([...gaps].sort((a, b) => b - a));
    expect(gaps.at(-1)).toBeLessThan(150);
    expect(click(end, end + 20)).toBeUndefined();
    expect(click(2 * end, end)).toBe('fuseTick');
    expect(click(2 * end, 2 * end - 810)).toBe('fuseFast');
    expect(click(2 * end, 2 * end - 806)).toBeUndefined();
  },
);

it('replays only the final blast at half speed and keeps the survivor and roster untouched', () => {
  const room = game(3, 1);
  const before = snapshot(room, 14950);
  tick(room, 5000);
  expect(finishClip([before], snapshot(room, 15000))).toBeNull();
  const history = [19700, 19770, 19840, 19910, 19980].map((t) => snapshot(room, t));
  tick(room, 10000);
  const result = snapshot(room, 20000);
  const clip = finishClip(history, result)!;
  expect(clip.game).toBe('bomb');
  expect(clip.duration).toBeLessThan(CONFIG.resultsMs - 2000);
  expect(playbackAt(clip, 280).serverNow).toBe(20280);
  const rewind = playbackAt(clip, BLAST_LIVE_MS);
  expect(rewind.state.bomb?.holder).toBe(clip.victim.color);
  expect(rewind.serverNow).toBe(19780);
  const blast = playbackAt(clip, BLAST_LIVE_MS + 440);
  expect(blast.serverNow).toBe(20000);
  expect(playbackAt(clip, BLAST_LIVE_MS + 640).serverNow).toBe(20100);
  const now = 20300;
  const airborne = result.players.filter((p) => blastFlight(p, result.bomb, now));
  expect(airborne.map((p) => p.id)).toEqual([clip.victim.id]);
  const pose = blastFlight(clip.victim, result.bomb, now)!;
  expect(pose.height).toBeGreaterThan(1);
  expect(Math.abs(pose.spin)).toBeGreaterThan(2);
  expect(blastFlight(clip.victim, result.bomb, 20000 + BLAST_FLIGHT_MS)).toBeNull();
  expect(result.phase).toBe('roundResults');
  expect(result.players.filter((p) => p.alive)).toHaveLength(1);
  expect(finishClip(history.slice(-1), result)).toBeNull();
  expect(finishClip(history, { ...result, serverTime: 22000 })).toBeNull();
});

it('keeps the smoke and flame batch bounded and makes the replay repeatable', () => {
  function sample(t: number, lite = false) {
    const parts: number[][] = [];
    samplePlume(t, lite, (...fields) => parts.push(fields));
    return parts;
  }
  for (let t = 0; t < PLUME_MS; t += 10) {
    expect(sample(t).length).toBeLessThanOrEqual(MAX_PUFFS);
    expect(sample(t, true).length).toBeLessThanOrEqual(9);
  }
  expect(sample(230)).toEqual(sample(230));
  expect(sample(230).length).toBe(MAX_PUFFS);
  expect(sample(710).length).toBeGreaterThan(0);
  expect(sample(-1)).toHaveLength(0);
  expect(sample(PLUME_MS)).toHaveLength(0);
});

it.each([0, 1] as const)('uses Jolt contacts and keeps fuse %i on transfer', (rule) => {
  const r = game(2, rule);
  const [a, b] = r.players;
  r.bomb!.holder = a.color;
  const before = snapshot(r, 10000);
  expect(r.endsAt).toBe(10000 + BOMB_FUSES[rule]);
  a.x = 6;
  b.x = 7.3;
  dash(r, a, 10999);
  tick(r, 1033);
  tick(r, 1066);
  expect(r.bomb!.holder).toBe(b.color);
  expect(a.roundValue).toBe(1);
  expect(before.bomb!.holder).toBe(a.color);
  expect(r.endsAt).toEqual(before.endsAt);
  tick(r, BOMB_FUSES[rule]);
  expect(r.phase).toBe('roundResults');
  expect(b.alive).toBe(false);
  expect(r.history[0].standings).toMatchObject([
    { id: a.id, rank: 1, passes: 1 },
    { id: b.id, rank: 2, passes: 0 },
  ]);
  expect(() => dash(r, b, 20000)).toThrow('CANNOT_DASH');
  beginVote(r, 25000);
  expect(r.bomb).toBeUndefined();
  expect(r.players.every((p) => !p.push && !p.roundValue)).toBe(true);
});

it('allows only one pass on a pile-up and requires separation before a return', () => {
  const r = game(3);
  const [a, b, c] = r.players;
  r.bomb!.holder = a.color;
  function pile(ms: number) {
    [a, b, c].forEach((p, i) => {
      p.x = [6, 6.81, 5.19][i];
      p.y = 4;
      p.push!.x = p.push!.y = 0;
    });
    tick(r, ms);
  }
  pile(1000);
  expect(r.bomb!.holder).toBe(b.color);
  pile(1200);
  pile(2000);
  expect(r.bomb!.holder).toBe(b.color);
  a.x = 2;
  b.x = 9;
  c.x = 5;
  tick(r, 2033);
  pile(2066);
  expect(r.bomb!.holder).toBe(a.color);
  expect(r.players.map((p) => p.roundValue)).toEqual([1, 1, 0]);
});

it('explodes before a late tag, deals only to survivors and ends with one winner', () => {
  const r = game(6, 1);
  const initial = r.players.find((p) => p.color === r.bomb!.holder)!;
  for (const p of r.players) p.x = p.y = 4;
  for (let i = 1; i <= 5; i++) {
    const victim = r.bomb!.holder;
    tick(r, i * 5000);
    expect(r.players.filter((p) => p.alive)).toHaveLength(6 - i);
    expect(r.bomb!.blastColor).toBe(victim);
    expect(r.bomb!.holder).not.toBe(victim);
    if (i < 5) {
      expect(r.players.find((p) => p.color === r.bomb!.holder)?.alive).toBe(true);
      expect(r.endsAt).toBe(10000 + (i + 1) * 5000);
      expect(r.phase).toBe('playing');
    }
  }
  expect(initial.rank).toBe(6);
  expect(r.history[0].standings.map((p) => p.rank)).toEqual([1, 2, 3, 4, 5, 6]);
  expect(r.phase).toBe('roundResults');
});

it('keeps dashes on the floor and isolates simultaneous rooms', () => {
  const a = game(),
    b = game();
  const p = a.players[0];
  p.x = 0.44;
  p.faceX = -1;
  dash(a, p, 10999);
  const before = snapshot(b, 10000);
  for (let i = 0; i < 15; i++) {
    tick(a, 1033 + i * 33);
    tick(b, 1033 + i * 33);
  }
  expect(p.x).toBeCloseTo(0.43);
  expect(p.alive).toBe(true);
  expect(b.bomb).toEqual(before.bomb);
  expect(b.players[0].x).toBeCloseTo(before.players[0].x);
});

it('plays through solo with three bots, preserving the roster on rematch', () => {
  const r = game(1);
  expect(r.players.filter((p) => p.bot)).toHaveLength(3);
  for (let i = 1; i <= CONFIG.tickRate * 25 && r.phase === 'playing'; i++)
    tick(r, Math.round((i * 1000) / CONFIG.tickRate));
  expect(r.phase).toBe('roundResults');
  expect(r.players.filter((p) => p.alive)).toHaveLength(1);
  expect(r.players.some((p) => p.bot && p.lastSeq > 0)).toBe(true);
  step(r, r.endsAt, 0);
  startMatch(r, 60000);
  expect(r.players).toHaveLength(4);
  expect(r.bomb).toBeUndefined();
});

it('accepts six-game playlists and movement and dash in the last round only up to index 5', () => {
  const id = randomUUID(),
    matchId = randomUUID();
  expect(commandSchema.safeParse({ type: 'playlist', id, playlist: CLASSIC_GAMES }).success).toBe(true);
  expect(
    commandSchema.safeParse({ type: 'playlist', id, playlist: [...CLASSIC_GAMES, 'laser'] }).success,
  ).toBe(false);
  for (const round of [5, 6]) {
    expect(
      commandSchema.safeParse({ type: 'dash', id, phase: 'playing', matchId, round }).success,
    ).toBe(round === 5);
    expect(inputSchema.safeParse({ matchId, round, seq: 1, x: 1, y: 0 }).success).toBe(round === 5);
  }
});
