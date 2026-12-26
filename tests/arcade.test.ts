import { describe, expect, it } from 'vitest';
import {
  ARCADE_GAMES,
  COIN_SLOTS,
  RACE_GATES,
  compactFrame,
  expandFrame,
  icePad,
  laserField,
  makePlayer,
  meteorField,
  raceBridge,
  snapshot,
  type ArcadeGame,
  type Player,
} from '../packages/shared/src/index';
import {
  beginRound,
  beginVote,
  closeVote,
  createRoom,
  dash,
  finishRound,
  startMatch,
  step,
} from '../apps/server/src/engine';
import { configureTournament } from '../apps/server/src/tournament';

const start = 10000;
function arena(game: ArcadeGame, rule: 0 | 1 = 0) {
  const room = createRoom('ARCADE', 'a', 'Ola', 'classic', 0);
  room.players.push(makePlayer('b', 'Ali', 1, 'classic', 0));
  room.players.forEach((p) => (p.ready = true));
  room.playlist = [game];
  startMatch(room, 0);
  closeVote(room, 8000);
  room.vote!.selected = rule;
  beginRound(room, start);
  return room;
}
function place(p: Player, x: number, y: number) {
  p.x = x;
  p.y = y;
}
describe('Arcade arenas', () => {
  it('leaves a real opening in the beam and a short dash can cross it', () => {
    const room = arena('laser');
    const t = 2300;
    const beam = laserField(t, 0)[0];
    const [a, b] = room.players;
    place(a, beam.pos, beam.gap);
    place(b, beam.pos, 6.7);
    dash(room, b, start + t);
    step(room, start + t, 0);
    expect(b.alive).toBe(true);
    b.dashUntil = 0;
    step(room, start + t + 1, 0);
    expect(b.alive).toBe(false);
    expect(a.alive).toBe(true);
    expect(room.history[0].standings[0].id).toBe('a');
    expect(laserField(4750, 1).some((beam) => !beam.vertical)).toBe(true);
  });
  it('uses one storm pattern for all clients and only hits after the warning', () => {
    const room = arena('meteors', 1);
    const [a, b] = room.players;
    const before = snapshot(room, start + 100, 'a'),
      peer = snapshot(room, start + 100, 'b');
    expect(peer.stormSeed).toBe(before.stormSeed);
    expect(before).not.toHaveProperty('seed');
    const danger = meteorField(1400, 1, peer.stormSeed!);
    const target = danger[0];
    place(a, target.x, target.y);
    const safe = COIN_SLOTS.find((s) =>
      danger.every((m) => Math.hypot(m.x - s.x, m.y - s.y) > m.radius),
    )!;
    place(b, safe.x, safe.y);
    step(room, start + 1400, 0.03);
    expect(a.alive).toBe(true);
    step(room, start + 1460, 0.03);
    expect(a.alive).toBe(false);
    expect(b.alive).toBe(true);
    expect(room.phase).toBe('roundResults');
    beginVote(room, 20000);
    expect(room.stormSeed).toBeUndefined();
  });
  it('collects a slot once, steals at most once per dash and protects the victim briefly', () => {
    const r = arena('coins', 1);
    const [a, b] = r.players;
    place(a, 1.5, 1.2);
    step(r, start + 30, 0.03);
    expect(a.roundValue).toBe(1);
    expect(r.coins! & 1).toBe(0);
    b.roundValue = 4;
    place(b, 1.91, 1.2);
    dash(r, a, start + 35);
    step(r, start + 55, 0.02);
    expect([a.roundValue, b.roundValue]).toEqual([3, 2]);
    expect(b.feedback?.kind).toBe('robbed');
    step(r, start + 65, 0.01);
    expect([a.roundValue, b.roundValue]).toEqual([3, 2]);
    a.dashUntil = 0;
    place(a, 6, 2);
    place(b, 7, 2);
    step(r, start + 4700, 0.03);
    expect(r.coins! & 1).toBe(1);
    finishRound(r, start + 5000);
    expect(r.history[0].standings[0]).toMatchObject({ id: 'a', value: 3, points: 5 });
    beginVote(r, 20000);
    expect(r.coins).toBeUndefined();
  });
  it('carries a racer on a moving bridge, respawns at a checkpoint and rewards the finish', () => {
    const r = arena('racing');
    const a = r.players[0];
    place(a, RACE_GATES[0], raceBridge(100, 0, 0).y);
    step(r, start + 150, 0.05);
    expect(a.y).toBeCloseTo(raceBridge(150, 0, 0).y);
    place(a, 4.55, 5);
    step(r, start + 180, 0.03);
    expect(a.roundValue).toBe(1);
    place(a, 8.5, 7.5);
    step(r, start + 220, 0.03);
    expect(a.x).toBeCloseTo(4.75);
    expect(a.feedback?.kind).toBe('lava');
    expect(() => dash(r, a, start + 250)).toThrow('CANNOT_DASH');
    a.roundValue = 8;
    place(a, 11.4, 3);
    step(r, start + 820, 0.03);
    expect(a.finishedAt).toBe(start + 820);
    step(r, r.endsAt, 0.03);
    expect(r.history[0].standings[0].id).toBe(a.id);
  });
  it('scores time only inside the moving ice ring and retains momentum with no input', () => {
    const r = arena('ice');
    const p = r.players[0],
      pad = icePad(40, 0);
    place(p, pad.x, pad.y);
    p.input = { x: 1, y: 0, seq: 1 };
    p.inputAt = start;
    step(r, start + 40, 0.04);
    expect(p.roundValue).toBe(40);
    const x = p.x;
    p.input.x = 0;
    step(r, start + 80, 0.04);
    expect(p.x).toBeGreaterThan(x);
    expect(r.players[1].roundValue).toBe(0);
    expect(p.push!.x).toBeGreaterThan(0);
  });
  it.each(ARCADE_GAMES)('%s works with six seats and keeps snapshots independent', (game) => {
    const r = createRoom('ARCADE', 'a', 'Ola', 'classic', 0);
    r.playlist = [game];
    configureTournament(r, 2);
    for (let i = 1; i < 6; i++) r.players.push(makePlayer('p' + i, 'Guest' + i, i, 'classic', 0));
    r.players.forEach((p) => (p.ready = true));
    startMatch(r, 0);
    closeVote(r, 8000);
    beginRound(r, start);
    const view = snapshot(r, start);
    const wire = compactFrame(view);
    expect(expandFrame(JSON.parse(JSON.stringify(wire)))).toEqual(view);
    expect(wire.leg).toEqual([1, 2]);
    expect(wire).not.toHaveProperty('tournament');
    expect(JSON.stringify(wire).length).toBeLessThan(2300);
    for (let t = start + 33; t < start + 42000 && r.phase === 'playing'; t += 33) step(r, t, 0.033);
    expect(r.phase).toBe('roundResults');
    step(r, r.endsAt, 0.033);
    expect(r.tournament?.completed).toBe(1);
    expect(r.tournament?.standings).toHaveLength(6);
    expect(r.tournament?.standings[0].points).toBe(5);
  });
});
