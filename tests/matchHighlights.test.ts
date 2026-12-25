import { expect, it } from 'vitest';
import { arenaEvents, HighlightRecorder, matchMVPs } from '../apps/web/src/lib/matchHighlights';
import { beginRound, closeVote, createRoom, startMatch } from '../apps/server/src/engine';
import { makePlayer, snapshot, type GameKind } from '../packages/shared/src/index';

function game(kind: GameKind) {
  const room = createRoom('MOMENT', 'a', 'A', 'classic', 0);
  room.playlist = [kind];
  room.players.push(makePlayer('b', 'B', 1, 'classic', 0));
  for (const p of room.players) p.ready = true;
  startMatch(room, 0);
  closeVote(room, 8000);
  beginRound(room, 10000);
  return room;
}

it('awards MVP from final standings, breaking score ties by round wins and sharing exact ties', () => {
  const r = game('push');
  const a = { id: 'a', name: 'A', rank: 1, value: 0, points: 10, knockouts: 2 };
  const b = { id: 'b', name: 'B', rank: 2, value: 0, points: 5, knockouts: 0 };
  r.history = [{ game: 'push', vote: r.vote!, rule: 0, standings: [a, b] }];
  r.finalists = r.players.slice();
  r.players = [];
  expect(matchMVPs(r)).toMatchObject([{ id: 'a', wins: 1, knockouts: 2 }]);
  r.history.push({
    game: 'bomb',
    vote: r.vote!,
    rule: 0,
    standings: [{ ...b, rank: 1, passes: 3 }],
  });
  expect(matchMVPs(r)).toMatchObject([
    { id: 'a', wins: 1 },
    { id: 'b', wins: 1, passes: 3 },
  ]);
  r.finalists[1].score++;
  expect(matchMVPs(r)).toMatchObject([{ id: 'b' }]);
});

it('requires a confirmed handoff, ignores deals, duplicates and delayed or hidden frames', () => {
  const r = game('bomb');
  const recorder = new HighlightRecorder();
  r.bomb!.holder = 0;
  const prev = snapshot(r, 10100);
  recorder.observe(prev);
  r.bomb!.holder = 1;
  expect(arenaEvents(prev, snapshot(r, 10180))).toEqual([]);
  r.bomb!.passedAt = 10150;
  r.players.forEach((p) => (p.push!.hitAt = 10150));
  expect(arenaEvents(prev, snapshot(r, 10180))).toEqual([]);
  r.players[0].roundValue++;
  const pass = snapshot(r, 10180);
  expect(recorder.observe(pass)).toMatchObject([
    { kind: 'pass', actor: { id: 'a' }, target: { id: 'b' } },
  ]);
  expect(recorder.observe(pass)).toEqual([]);
  expect(recorder.observe(snapshot(r, 10200))).toEqual([]);
  expect(arenaEvents(prev, { ...pass, serverTime: 10900 })).toEqual([]);
  expect(arenaEvents(prev, { ...pass, round: 1 })).toEqual([]);
  recorder.observe(null);
  recorder.observe(prev);
  expect(recorder.observe(pass, true)).toEqual([]);
  expect(recorder.observe(pass)).toEqual([]);
});

it('identifies a last-second pass even when the next snapshot already shows a blast', () => {
  const r = game('bomb');
  r.endsAt = 13000;
  r.bomb!.holder = 0;
  const before = snapshot(r, 12950);
  r.players.forEach((p) => (p.push!.hitAt = 12980));
  r.players[0].roundValue++;
  r.players[1].alive = false;
  r.players[1].eliminatedAt = 13000;
  r.bomb = { holder: -1, passedAt: 12980, blastAt: 13002, blastColor: 1 };
  r.phase = 'roundResults';
  expect(arenaEvents(before, snapshot(r, 13020))).toMatchObject([
    { kind: 'pass', actor: { id: 'a' }, target: { id: 'b' }, priority: 95 },
    { kind: 'blast', actor: { id: 'b' } },
  ]);
});

it('captures a final knockout once, never counts forfeits, keeps one bounded best play until rematch', () => {
  const r = game('push');
  const recorder = new HighlightRecorder();
  for (let ms = 10000; ms <= 15000; ms += 50) recorder.observe(snapshot(r, ms));
  const p = r.players[1];
  p.alive = false;
  p.eliminatedAt = 15020;
  p.push!.by = 0;
  r.players[0].roundValue++;
  r.phase = 'roundResults';
  r.phaseStartedAt = 15020;
  p.eligible = false;
  const prev = game('push');
  prev.matchId = r.matchId;
  expect(arenaEvents(snapshot(prev, 15000), snapshot(r, 15050))).toEqual([]);
  p.eligible = true;
  expect(recorder.observe(snapshot(r, 15050))).toMatchObject([
    { kind: 'ko', actor: { id: 'a' }, target: { id: 'b' } },
  ]);
  expect(recorder.observe(snapshot(r, 15100))).toEqual([]);
  expect(recorder.best?.frames.length).toBe(26);
  expect(recorder.best?.frames.at(-1)?.phaseStartedAt).toBe(10000);
  const next = game('doors');
  next.round = 1;
  next.matchId = r.matchId;
  for (let ms = 16000; ms <= 16500; ms += 50) recorder.observe(snapshot(next, ms));
  next.players[0].finishedAt = 16520;
  expect(recorder.observe(snapshot(next, 16550))[0].kind).toBe('finish');
  expect(recorder.best?.event.kind).toBe('ko');
  next.matchId = 'rematch';
  recorder.observe(snapshot(next, 17000));
  expect(recorder.best).toBeNull();
});

it('retains only a short tail, disconnects clips across gaps and clears the cache on leave', () => {
  const r = game('batteries');
  const recorder = new HighlightRecorder();
  for (let ms = 10000; ms <= 13000; ms += 25) recorder.observe(snapshot(r, ms));
  r.players[0].feedback = { kind: 'deposit', at: 13025, value: 3 };
  for (let ms = 13025; ms < 14000; ms += 25) recorder.observe(snapshot(r, ms));
  expect(recorder.best?.frames).toHaveLength(36);
  expect(recorder.best?.event.kind).toBe('deposit');
  recorder.observe(null);
  expect(recorder.best).toBeNull();
  recorder.observe(snapshot(r, 14000));
  r.players[1].feedback = { kind: 'deposit', at: 14990, value: 2 };
  expect(recorder.observe(snapshot(r, 15000))).toEqual([]);
  expect(recorder.best).toBeNull();
});
