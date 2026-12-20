import { describe, it, expect } from 'vitest';
import {
  CONFIG,
  advancePosition,
  makePlayer,
  rankings,
  resolveVote,
  safeZone,
  snapshot,
  voteZone,
  ZONE_GRACE,
} from '../packages/shared/src/index';
import {
  addBotToRoom,
  beginRound,
  closeVote,
  createRoom,
  dash,
  finishRound,
  restorePlayer,
  startMatch,
  step,
} from '../apps/server/src/engine';
import { buildHistory, summarize } from '../apps/server/src/history';
const NOW = 1000000;
describe('reconnect eligibility', () => {
  it('enforces the reservation deadline even if the next simulation tick has not run', () => {
    const r = room();
    startMatch(r, NOW);
    const p = r.players[1];
    p.connected = false;
    p.disconnectedAt = NOW;
    p.input = { x: 1, y: 0, seq: 2 };
    restorePlayer(r, p, NOW + CONFIG.reconnectMs);
    expect(p.connected).toBe(true);
    expect(p.eligible).toBe(false);
    expect(p.alive).toBe(false);
    expect(p.input.x).toBe(0);
  });
  it('preserves an elimination during a short reconnect and permits participation next match', () => {
    const r = room();
    startMatch(r, NOW);
    const p = r.players[1];
    p.connected = false;
    p.disconnectedAt = NOW;
    p.alive = false;
    restorePlayer(r, p, NOW + 1000);
    expect(p.alive).toBe(false);
    expect(p.eligible).toBe(true);
    r.phase = 'finished';
    startMatch(r, NOW + 2000);
    expect(p.alive).toBe(true);
  });
});
function room() {
  const r = createRoom('ABC234', 'host', 'عمر', 'classic', NOW);
  r.players.push(makePlayer('guest', 'نور', 1, 'sprout', NOW));
  for (const p of r.players) p.ready = true;
  return r;
}
describe('authoritative voting', () => {
  it('counts positions and grants only losing voters a bonus', () => {
    const players = [
      { id: 'a', x: 2, y: 3 },
      { id: 'b', x: 3, y: 3 },
      { id: 'c', x: 9, y: 3 },
      { id: 'd', x: 6, y: 3 },
    ];
    expect(resolveVote(players, () => 0.9)).toEqual({
      counts: [2, 1],
      selected: 0,
      minority: ['c'],
      tied: false,
    });
  });
  it('ties and all-abstain votes grant nobody a bonus', () => {
    expect(
      resolveVote(
        [
          { id: 'a', x: 2, y: 2 },
          { id: 'b', x: 9, y: 2 },
        ],
        () => 0.9,
      ),
    ).toEqual({ counts: [1, 1], selected: 1, minority: [], tied: true });
    expect(resolveVote([{ id: 'a', x: 6, y: 4 }], () => 0.1).minority).toEqual([]);
  });
  it('uses disjoint boundaries and ignores off-zone players', () => {
    expect(voteZone({ x: 5.2, y: 3 })).toBe(0);
    expect(voteZone({ x: 5.21, y: 3 })).toBe(null);
    expect(voteZone({ x: 6.8, y: 3 })).toBe(1);
    expect(voteZone({ x: 2, y: 0.9 })).toBe(null);
  });
  it('locks once before play and snapshots hide server secrets', () => {
    const r = room();
    startMatch(r, NOW);
    r.players[0].x = 2;
    r.players[1].x = 9;
    step(r, r.endsAt, 1 / 30);
    expect(r.phase).toBe('reveal');
    const result = r.vote;
    step(r, r.endsAt - 1, 1 / 30);
    expect(r.vote).toBe(result);
    expect(snapshot(r, NOW)).not.toHaveProperty('seed');
  });
});
describe('movement and dash', () => {
  it('normalizes diagonal movement and respects arena bounds', () => {
    const straight = advancePosition({ x: 4, y: 4 }, { x: 1, y: 0 }, 0.1),
      diagonal = advancePosition({ x: 4, y: 4 }, { x: 1, y: 1 }, 0.1);
    expect(Math.hypot(diagonal.x - 4, diagonal.y - 4)).toBeCloseTo(straight.x - 4);
    expect(advancePosition({ x: 11.7, y: 0.3 }, { x: 1, y: -1 }, 1).x).toBe(12 - CONFIG.radius);
  });
  it('uses a fresh thumb turn for a same-tick dash and preserves full dash speed', () => {
    const r = room();
    startMatch(r, NOW);
    const p = r.players[0];
    p.input = { x: 0.3, y: -0.4, seq: 1 };
    p.inputAt = NOW;
    dash(r, p, NOW + 1);
    expect(p.dashX).toBeCloseTo(0.6);
    expect(p.dashY).toBeCloseTo(-0.8);
  });
  it('ignores stale thumb input when aiming a dash', () => {
    const r = room();
    startMatch(r, NOW);
    const p = r.players[0];
    p.faceX = 0;
    p.faceY = 1;
    p.input = { x: -1, y: 0, seq: 1 };
    p.inputAt = NOW;
    dash(r, p, NOW + CONFIG.inputTtl + 1);
    expect(p.dashX).toBe(0);
    expect(p.dashY).toBe(1);
  });
  it('consumes normal dash before bonus and rejects repeated activation', () => {
    const r = room();
    startMatch(r, NOW);
    closeVote(r, NOW + 8000);
    beginRound(r, NOW + 9200);
    const p = r.players[0];
    p.bonus = 1;
    dash(r, p, NOW + 9300);
    expect(p.bonus).toBe(1);
    expect(() => dash(r, p, NOW + 9350)).toThrow('DASH_ACTIVE');
    dash(r, p, NOW + 9500);
    expect(p.bonus).toBe(0);
    expect(() => dash(r, p, NOW + 9700)).toThrow('DASH_COOLDOWN');
  });
  it('expires stale movement and does not replay it after a phase change', () => {
    const r = room();
    startMatch(r, NOW);
    const p = r.players[0];
    p.input = { x: 1, y: 0, seq: 1 };
    p.inputAt = NOW;
    const x = p.x;
    step(r, NOW + 300, 0.1);
    expect(p.x).toBe(x);
  });
  it('allows crossing a hole during dash but eliminates on an unsafe landing', () => {
    const r = room();
    startMatch(r, NOW);
    closeVote(r, NOW + 8000);
    beginRound(r, NOW + 9200);
    const p = r.players[0];
    r.tiles.forEach((t) => (t.fallsAt = 0));
    r.players.forEach((p) => (p.dashUntil = NOW + 9400));
    step(r, NOW + 9300, 0.01);
    expect(p.alive).toBe(true);
    step(r, NOW + 9500, 0.01);
    expect(p.alive).toBe(false);
    expect(p.feedback?.kind).toBe('fellThrough');
  });
  it.each([0, 1] as const)('teaches a confirmed landing for tile rule %s', (rule) => {
    const r = createRoom('TRAIN1', 'host', 'Learner', 'classic', NOW, true);
    startMatch(r, NOW);
    closeVote(r, NOW + 8000);
    r.vote!.selected = rule;
    const start = NOW + 9200;
    beginRound(r, start);
    const p = r.players[0];
    expect(r.practiceGapX).toBe(rule === 0 ? 1 : 5);
    dash(r, p, start);
    // Exercise a delayed server tick as well as a normal 30 Hz crossing.
    if (rule === 0) step(r, start + 185, 1 / 30);
    else for (let tick = 1; tick <= 6; tick++) step(r, start + (tick * 1000) / 30, 1 / 30);
    expect(p.x).toBeCloseTo(r.practiceGapX! - 0.2 + CONFIG.dashDistance);
    expect(p.alive).toBe(true);
    expect(p.feedback?.kind).toBe('gapCleared');
    expect(Math.floor(p.x)).toBe(r.practiceGapX! + 1);
  });
});
describe('rounds, scoring and reconnects', () => {
  it.each([0, 1] as const)('runs safe zone rule %i with escape grace and bot steering', (rule) => {
    const r = room();
    const bot = addBotToRoom(r, NOW);
    r.playlist = ['zone'];
    startMatch(r, NOW);
    closeVote(r, NOW + CONFIG.voteMs);
    r.vote!.selected = rule;
    const start = r.endsAt;
    beginRound(r, start);
    const [host, guest] = r.players;
    const elapsed = 15000;
    const zone = safeZone(elapsed, rule);
    expect(rule === 0 ? zone.y : zone.x).toBe(rule === 0 ? 4 : 6);
    expect(rule === 0 ? zone.x : zone.y).not.toBe(rule === 0 ? 6 : 4);
    Object.assign(host, { x: zone.x, y: zone.y });
    Object.assign(bot, { x: 1, y: 1 });
    Object.assign(guest, { x: 11.7, y: 7.7 });
    step(r, start + elapsed, 1 / 30);
    expect(bot.input.x).toBeGreaterThan(0);
    expect(guest.alive).toBe(true);
    Object.assign(guest, { x: zone.x, y: zone.y });
    step(r, start + elapsed + 100, 1 / 30);
    expect(guest.outsideZoneSince).toBeUndefined();
    Object.assign(guest, { x: 11.7, y: 7.7 });
    step(r, start + elapsed + 200, 1 / 30);
    step(r, start + elapsed + 200 + ZONE_GRACE, 1 / 30);
    expect(guest.alive).toBe(false);
    expect(bot.alive).toBe(false);
    expect(host.alive).toBe(true);
  });

  it('eliminates a hard bot and a human on the same tick outside the zone', () => {
    const r = room();
    const bot = addBotToRoom(r, NOW, 'en', 'hard');
    r.playlist = ['zone'];
    startMatch(r, NOW);
    closeVote(r, r.endsAt);
    const start = r.endsAt;
    beginRound(r, start);
    const t = start + 20000;
    const zone = safeZone(20000, r.vote!.selected);
    Object.assign(r.players[0], { x: zone.x, y: zone.y });
    const pair = [r.players[1], bot];
    for (const p of pair) Object.assign(p, { x: 0.3, y: 0.3 });
    for (const dt of [0, 100, 200, 299, 300]) {
      step(r, t + dt, 1 / 30);
      for (const p of pair) expect(p.alive).toBe(dt < 300);
    }
  });

  it('uses competition ranks for ties', () => {
    expect(rankings([10, 10, 5, 3], (n) => n).map((x) => x.rank)).toEqual([1, 1, 3, 4]);
  });
  it('completes four games and resets rematch totals', () => {
    const r = room();
    startMatch(r, NOW);
    let time = NOW;
    for (let round = 0; round < 4; round++) {
      closeVote(r, time + 8000);
      beginRound(r, time + 9200);
      finishRound(r, time + 54000);
      step(r, r.endsAt, 1 / 30);
      time += 60000;
    }
    expect(r.phase).toBe('finished');
    expect(r.history.map((h) => h.game)).toEqual(['tiles', 'batteries', 'doors', 'zone']);
    expect(r.players.every((p) => p.score === 20)).toBe(true);
    const oldId = r.matchId;
    startMatch(r, time);
    expect(r.matchId).not.toBe(oldId);
    expect(r.players[0].score).toBe(0);
    expect(r.history).toHaveLength(0);
  });
  it('keeps the match during grace, then cancels when fewer than two remain', () => {
    const r = room();
    startMatch(r, NOW);
    r.players[1].connected = false;
    r.players[1].disconnectedAt = NOW;
    step(r, NOW + 1000, 0.01);
    expect(r.phase).toBe('vote');
    step(r, NOW + CONFIG.reconnectMs + 1, 0.01);
    expect(r.phase).toBe('cancelled');
  });
  it('transfers host after grace', () => {
    const r = room();
    r.players[0].connected = false;
    r.players[0].disconnectedAt = NOW;
    step(r, NOW + CONFIG.reconnectMs + 1, 0.01);
    expect(r.hostId).toBe('guest');
  });
  it('picks up at most three batteries and deposits their actual value', () => {
    const r = room();
    startMatch(r, NOW);
    r.round = 1;
    r.game = 'batteries';
    closeVote(r, NOW + 8000);
    beginRound(r, NOW + 9200);
    const p = r.players[0];
    p.x = 6;
    p.y = 3.5;
    r.batteries = Array.from({ length: 5 }, (_, id) => ({
      id,
      x: 6,
      y: 3.5,
      value: 2,
      active: true,
      respawnAt: 0,
    }));
    step(r, NOW + 9300, 0.01);
    expect(p.carried).toEqual([2, 2, 2]);
    p.x = 3;
    p.y = 7;
    step(r, NOW + 9400, 0.01);
    expect(p.roundValue).toBe(6);
    expect(p.feedback).toMatchObject({ kind: 'deposit', value: 6 });
    expect(p.carried).toEqual([]);
  });
  it('wrong doors reset position; correct doors advance and finish three stages', () => {
    const r = room();
    startMatch(r, NOW);
    r.round = 2;
    r.game = 'doors';
    closeVote(r, NOW + 8000);
    beginRound(r, NOW + 9200);
    r.doors.forEach((d) => {
      d.symbols = [0, 1, 2];
      d.target = 1;
    });
    const p = r.players[0];
    p.x = 3;
    p.y = 1;
    step(r, NOW + 9300, 0.01);
    expect(p.doorStage).toBe(0);
    expect(p.y).toBe(6.8);
    expect(p.feedback?.kind).toBe('wrongDoor');
    for (let i = 0; i < 3; i++) {
      p.x = 6;
      p.y = 1;
      step(r, NOW + 9400 + i * 100, 0.01);
    }
    expect(p.doorStage).toBe(3);
    expect(p.finishedAt).not.toBeNull();
  });
  it('switches the live deposit bay at the same deadline for every carrier', () => {
    const r = room();
    startMatch(r, NOW);
    closeVote(r, NOW);
    r.game = 'batteries';
    beginRound(r, NOW);
    r.batteries = [];
    const p = r.players[0];
    Object.assign(p, { x: 9, y: 7, carried: [2, 1] });
    step(r, NOW + 11999, 0);
    expect(p.roundValue).toBe(0);
    step(r, NOW + 12000, 0);
    expect(p.roundValue).toBe(3);
    p.x = 3;
    p.carried = [1];
    step(r, NOW + 12500, 0);
    expect(p.carried).toEqual([1]);
  });
  it('starts a shared irreversible fuse underfoot after the opening grace period', () => {
    const r = room();
    startMatch(r, NOW);
    closeVote(r, NOW);
    beginRound(r, NOW);
    r.tiles.forEach((t) => (t.fallsAt = NOW + 40000));
    const p = r.players[0];
    const tile = r.tiles.find((t) => t.x === p.x && t.y === p.y)!;
    const armed = NOW + CONFIG.tileGraceMs;
    step(r, armed - 1, 0);
    expect(tile.fallsAt).toBe(NOW + 40000);
    step(r, armed, 0);
    expect(tile.fallsAt).toBe(armed + CONFIG.footprintFuseMs);
    p.x += 1;
    step(r, armed + 400, 0);
    expect(tile.fallsAt).toBe(armed + CONFIG.footprintFuseMs);
    p.x = tile.x + 0.5;
    step(r, tile.fallsAt, 0);
    expect(p.alive).toBe(false);
  });
  it('lets a carrier cross an inactive or warning trap and drops cargo on activation', () => {
    const r = room();
    startMatch(r, NOW);
    closeVote(r, NOW);
    r.game = 'batteries';
    beginRound(r, NOW);
    r.batteries = [];
    const p = r.players[0];
    Object.assign(p, { x: 3, y: 4.5, carried: [2] });
    for (const offset of [1300, 2900]) {
      step(r, NOW + offset, 0);
      expect(p.carried).toEqual([2]);
    }
    step(r, NOW + 3600, 0);
    expect(p.feedback?.kind).toBe('lostBattery');
    expect(p.carried).toEqual([]);
  });
  it('judges the door order shown to each racer from their own stage start', () => {
    const r = room();
    startMatch(r, NOW);
    closeVote(r, NOW);
    r.game = 'doors';
    r.vote!.selected = 1;
    beginRound(r, NOW);
    const at = NOW + CONFIG.doorSwapMs;
    r.players.forEach((p, i) =>
      Object.assign(p, {
        doorStage: 1,
        doorStageAt: i === 0 ? NOW : at,
        x: i === 0 ? 6 : 3,
        y: 1,
      }),
    );
    Object.assign(r.doors[1], { symbols: [0, 1, 2], target: 0 });
    expect(snapshot(r, at, r.players[0].id).doors[1].symbols).toEqual([2, 0, 1]);
    expect(snapshot(r, at, r.players[1].id).doors[1].symbols).toEqual([0, 1, 2]);
    step(r, at, 0);
    expect(r.players.map((p) => p.doorStage)).toEqual([2, 2]);
  });
  it('drops a real battery on traps with a short pickup delay', () => {
    const r = room();
    startMatch(r, NOW);
    r.game = 'batteries';
    closeVote(r, NOW + 8000);
    beginRound(r, NOW + 9200);
    const p = r.players[0];
    p.x = 3;
    p.y = 4.5;
    p.carried = [2];
    r.batteries = [];
    step(r, NOW + 9300, 0.01);
    expect(p.carried).toEqual([]);
    expect(r.batteries).toHaveLength(1);
    expect(r.batteries[0]).toMatchObject({
      value: 2,
      dropped: true,
      active: true,
      pickupAt: NOW + 9900,
    });
    p.x = r.batteries[0].x;
    p.y = r.batteries[0].y;
    step(r, NOW + 9400, 0.01);
    expect(p.carried).toEqual([]);
    step(r, NOW + 10000, 0.01);
    expect(p.carried).toEqual([2]);
  });
  it('does not expose the clue after the disappearing-clue deadline', () => {
    const r = room();
    startMatch(r, NOW);
    r.game = 'doors';
    closeVote(r, NOW + 8000);
    r.vote!.selected = 0;
    beginRound(r, NOW + 9200);
    expect(snapshot(r, NOW + 9300).doors[0].clue).not.toBeNull();
    expect(snapshot(r, NOW + 13000).doors[0].clue).toBeNull();
    expect(snapshot(r, NOW + 13000).doors[0]).not.toHaveProperty('target');
  });
  it('gives later stages their own hint window without exposing another player’s clue', () => {
    const r = room();
    startMatch(r, NOW);
    r.game = 'doors';
    closeVote(r, NOW + 8000);
    r.vote!.selected = 0;
    beginRound(r, NOW + 9200);
    const guest = r.players[1];
    guest.doorStage = 1;
    guest.doorStageAt = NOW + 14000;
    expect(snapshot(r, NOW + 14100, 'host').doors[1].clue).toBeNull();
    expect(snapshot(r, NOW + 14100, 'guest').doors[1].clue).not.toBeNull();
    expect(snapshot(r, NOW + 17101, 'guest').doors[1].clue).toBeNull();
  });
});

describe('AI bots', () => {
  it('varies zone routes across players and matches even from identical starts', () => {
    const paths = new Set<string>();
    for (const seed of [7, 8, 9]) {
      const r = createRoom('BOT234', 'host', 'Omar', 'classic', NOW);
      r.players[0].ready = true;
      const bots = Array.from({ length: 5 }, () => addBotToRoom(r, NOW));
      r.playlist = ['zone'];
      startMatch(r, NOW);
      r.seed = seed;
      closeVote(r, r.endsAt);
      r.vote!.selected = 0;
      const start = r.endsAt;
      beginRound(r, start);
      for (const bot of bots) Object.assign(bot, { x: 6, y: 4 });
      const routes = bots.map(() => '');
      for (let frame = 1; frame <= 180; frame++) {
        step(r, start + (frame * 1000) / 30, 1 / 30);
        if (frame % 30 === 0) bots.forEach((bot, i) => {
          routes[i] += `/${Math.round(bot.x)},${Math.round(bot.y)}`;
        });
      }
      for (const route of routes) paths.add(route);
    }
    expect(paths.size).toBe(15);
  });

  it('mixes levels in one room and gives slower bots more time to react', () => {
    const r = createRoom('BOT234', 'host', 'Omar', 'classic', NOW);
    r.players[0].ready = true;
    const easy = addBotToRoom(r, NOW, 'ar', 'easy');
    const medium = addBotToRoom(r, NOW, 'ar', 'medium');
    const hard = addBotToRoom(r, NOW, 'en', 'hard');
    r.playlist = ['zone'];
    startMatch(r, NOW);
    closeVote(r, r.endsAt);
    const start = r.endsAt;
    beginRound(r, start);
    expect(snapshot(r, start).players.map((p) => p.botDifficulty))
      .toEqual([undefined, 'easy', 'medium', 'hard']);
    r.seed = 42;
    for (const bot of [easy, medium, hard]) Object.assign(bot, { x: 2, y: 2 });
    const speed = (p: typeof easy) => Math.hypot(p.input.x, p.input.y);
    step(r, start + 300, 1 / 30);
    expect(speed(hard)).toBeCloseTo(1);
    expect(speed(medium)).toBe(0);
    step(r, start + 600, 1 / 30);
    expect(speed(medium)).toBeGreaterThan(0);
    expect(speed(easy)).toBe(0);
    step(r, start + 1000, 1 / 30);
    expect(speed(easy)).toBeGreaterThan(0);
    expect(speed(easy)).toBeLessThan(speed(medium));
    expect(speed(medium)).toBeLessThan(speed(hard));
    step(r, start + 1100, 1 / 30);
    expect(easy.inputAt).toBe(start + 1000);
    expect(hard.inputAt).toBe(start + 1100);
  });

  it.each([0, 1] as const)(
    'allows mistakes and rewards faster reactions in zone rule %i',
    (rule) => {
      // Easy bots rarely finish a horizontal crossing. Sample 500 seats per
      // difficulty to distinguish rare survival from an impossible finish.
      const matches = 100;
      for (const tickMs of [1000 / 30, 47]) {
        const survivors = (['easy', 'medium', 'hard'] as const).map((difficulty) => {
          let alive = 0;
          for (let seed = 1; seed <= matches; seed++) {
            const r = createRoom('BOT234', 'host', 'Omar', 'classic', NOW);
            r.players[0].ready = true;
            const bots = Array.from({ length: 5 }, () => addBotToRoom(r, NOW, 'en', difficulty));
            r.playlist = ['zone'];
            r.training = true;
            startMatch(r, NOW);
            r.seed = seed;
            closeVote(r, r.endsAt);
            r.vote!.selected = rule;
            const start = r.endsAt;
            beginRound(r, start);
            const end = r.endsAt;
            for (let f = 1; r.phase === 'playing' && f * tickMs <= end - start; f++) {
              step(r, start + f * tickMs, tickMs / 1000);
            }
            alive += bots.filter((bot) => bot.alive).length;
          }
          return alive;
        });
        const [easy, medium, hard] = survivors;
        expect(easy).toBeGreaterThan(0);
        expect(easy).toBeLessThan(medium);
        expect(medium).toBeLessThan(hard);
        expect(hard).toBeLessThan(matches * 5);
      }
    },
  );

  it('keeps batteries bots moving when the field is empty and curves around collinear traps', () => {
    const r = createRoom('BAT234', 'host', 'Omar', 'classic', NOW);
    r.players[0].ready = true;
    const carrier = addBotToRoom(r, NOW, 'en', 'hard');
    const roamer = addBotToRoom(r, NOW, 'en', 'medium');
    r.playlist = ['batteries'];
    r.training = true;
    startMatch(r, NOW);
    closeVote(r, r.endsAt);
    const start = r.endsAt;
    beginRound(r, start);
    for (const b of r.batteries) {
      b.active = false;
      b.respawnAt = start + 6000;
    }
    // Collinear path: carrier at (3, 3.4) -> active trap at (3, 4.5) -> active dock at (3, 6.95)
    Object.assign(carrier, { x: 3, y: 3.4, carried: [2] });
    Object.assign(roamer, { x: 6, y: 2.0, carried: [] });
    step(r, start + 600, 1 / 30);
    expect(Math.hypot(carrier.input.x, carrier.input.y)).toBeGreaterThan(0.9);
    expect(Math.abs(carrier.input.x)).toBeGreaterThan(0.2);
    expect(Math.hypot(roamer.input.x, roamer.input.y)).toBeGreaterThan(0.5);
    for (let t = start + 633; t <= start + 4200 && carrier.roundValue === 0; t += 33) {
      step(r, t, 1 / 30);
    }
    expect(carrier.roundValue).toBe(2);
  });

  it('ignores tile fall times before a warning is visible', () => {
    const r = createRoom('BOT234', 'host', 'Omar', 'classic', NOW);
    r.players[0].ready = true;
    const bot = addBotToRoom(r, NOW, 'en', 'hard');
    startMatch(r, NOW);
    closeVote(r, r.endsAt);
    const start = r.endsAt;
    beginRound(r, start);
    const now = start + 1000;
    const decide = (safeX: number) => {
      Object.assign(bot, { x: 6, y: 3.5, inputAt: 0 });
      for (const tile of r.tiles) {
        tile.fallsAt = now + (tile.x === safeX ? 9000 : CONFIG.tileWarningMs + 1);
      }
      step(r, now, 1 / 30);
      return bot.input.x;
    };
    expect(decide(5)).toBe(decide(6));
  });

  it.each([0, 1] as const)('recovers from wrong doors under rule %i', (rule) => {
    const r = createRoom('BOT234', 'host', 'Omar', 'classic', NOW);
    r.players[0].ready = true;
    const bot = addBotToRoom(r, NOW, 'en', 'easy');
    r.playlist = ['doors'];
    startMatch(r, NOW);
    r.seed = 6; // The easy bot misremembers the first two doors for this layout.
    closeVote(r, r.endsAt);
    r.vote!.selected = rule;
    const start = r.endsAt;
    beginRound(r, start);
    const mistakes = new Set<number>();
    for (let t = start; t < start + CONFIG.roundMs && !bot.finishedAt; t += 50) {
      step(r, t, 0.05);
      if (bot.feedback?.kind === 'wrongDoor') mistakes.add(bot.feedback.at);
    }
    expect(mistakes.size).toBeGreaterThan(0);
    expect(mistakes.size).toBeLessThanOrEqual(3);
    expect(bot.doorStage).toBe(3);
  });

  it('can misremember a faded clue twice but never repeats a rejected door', () => {
    const attempts = new Set<number>();
    for (let seed = 1; seed <= 24; seed++) {
      const r = createRoom('BOT234', 'host', 'Omar', 'classic', NOW);
      r.players[0].ready = true;
      const bot = addBotToRoom(r, NOW);
      expect(bot.botDifficulty).toBe('easy');
      r.playlist = ['doors'];
      startMatch(r, NOW);
      r.seed = seed;
      closeVote(r, r.endsAt);
      r.vote!.selected = 0;
      const start = r.endsAt;
      beginRound(r, start);
      const tried = new Set<number>();
      for (let t = start; t < start + CONFIG.roundMs && !bot.doorStage; t += 50) {
        const x = bot.x;
        step(r, t, 0.05);
        if (bot.feedback?.at !== t) continue;
        const door = Math.round(x / 3);
        expect(tried.has(door)).toBe(false);
        tried.add(door);
      }
      expect(bot.doorStage).toBe(1);
      attempts.add(tried.size);
    }
    expect(attempts).toEqual(new Set([1, 2, 3]));
  });

  it('pauses briefly after banking on easy and then resumes collecting', () => {
    const r = createRoom('BOT234', 'host', 'Omar', 'classic', NOW);
    r.players[0].ready = true;
    const bot = addBotToRoom(r, NOW);
    r.playlist = ['batteries'];
    startMatch(r, NOW);
    r.seed = 42;
    closeVote(r, r.endsAt);
    const start = r.endsAt;
    beginRound(r, start);
    const now = start + 2000;
    Object.assign(bot, { x: 3, y: 7, feedback: { kind: 'deposit', at: now, value: 2 } });
    step(r, now + 500, 1 / 30);
    expect(Math.hypot(bot.input.x, bot.input.y)).toBe(0);
    step(r, now + 1300, 1 / 30);
    expect(Math.hypot(bot.input.x, bot.input.y)).toBeCloseTo(0.48, 2);
  });

  it('fills up to six slots with ready bots and starts with one human host', () => {
    const r = createRoom('BOT234', 'host', 'عمر', 'sprout', NOW);
    r.players[0].ready = true;
    for (let i = 0; i < 5; i++) {
      const b = addBotToRoom(r, NOW, 'ar');
      expect(b.bot).toBe(true);
      expect(b.ready).toBe(true);
    }
    expect(() => addBotToRoom(r, NOW, 'ar')).toThrow('ROOM_FULL');
    startMatch(r, NOW);
    expect(r.phase).toBe('vote');
  });

  it('votes, collects and banks batteries, and clears doors autonomously', () => {
    const r = createRoom('BOT567', 'host', 'Omar', 'classic', NOW);
    r.players[0].ready = true;
    const bot = addBotToRoom(r, NOW, 'en');
    startMatch(r, NOW);
    for (let t = NOW; t < NOW + 4500; t += 50) step(r, t, 0.05);
    expect(voteZone(bot)).not.toBeNull();

    // Batteries round
    r.game = 'batteries';
    closeVote(r, NOW + 8000);
    beginRound(r, NOW + 9200);
    for (let t = NOW + 9200; t < NOW + 28000; t += 50) step(r, t, 0.05);
    expect(bot.roundValue).toBeGreaterThan(0);

    // Doors round
    r.game = 'doors';
    closeVote(r, NOW + 30000);
    beginRound(r, NOW + 31200);
    for (let t = NOW + 31200; t < NOW + 48000; t += 50) {
      if (r.phase !== 'playing') break;
      step(r, t, 0.05);
    }
    expect(bot.doorStage).toBeGreaterThan(0);
  });

  it('never promotes a bot to host and cancels when no humans remain', () => {
    const r = createRoom('BOT890', 'host', 'Omar', 'classic', NOW);
    r.players[0].ready = true;
    addBotToRoom(r, NOW, 'en');
    addBotToRoom(r, NOW, 'en');
    startMatch(r, NOW);
    r.players[0].connected = false;
    r.players[0].disconnectedAt = NOW;
    step(r, NOW + 1000, 0.05);
    expect(r.phase).toBe('vote');
    expect(r.hostId).toBe('host');
    step(r, NOW + CONFIG.reconnectMs + 50, 0.05);
    expect(r.phase).toBe('cancelled');
    expect(r.reason).toBe('NOT_ENOUGH_CONNECTED');
    expect(r.hostId).toBe('host');
  });
});

describe('custom host playlists', () => {
  it('runs a custom two-round order and finishes after the second round', () => {
    const r = room();
    r.playlist = ['doors', 'batteries'];
    startMatch(r, NOW);
    expect(r.game).toBe('doors');
    closeVote(r, NOW + 8000);
    beginRound(r, NOW + 9200);
    finishRound(r, NOW + 20000);
    step(r, NOW + 20000 + CONFIG.resultsMs, 0.05);
    expect(r.phase).toBe('vote');
    expect(r.round).toBe(1);
    expect(r.game).toBe('batteries');
    closeVote(r, NOW + 30000);
    beginRound(r, NOW + 31200);
    finishRound(r, NOW + 45000);
    step(r, NOW + 45000 + CONFIG.resultsMs, 0.05);
    expect(r.phase).toBe('finished');
    expect(r.history.map((h) => h.game)).toEqual(['doors', 'batteries']);
  });

  it('supports five-round marathon playlists through round index 4', () => {
    const r = room();
    r.playlist = ['tiles', 'batteries', 'doors', 'tiles', 'doors'];
    startMatch(r, NOW);
    let t = NOW;
    for (let i = 0; i < 5; i++) {
      expect(r.round).toBe(i);
      expect(r.game).toBe(r.playlist[i]);
      closeVote(r, (t += 8000));
      beginRound(r, (t += 1200));
      finishRound(r, (t += 5000));
      step(r, (t += CONFIG.resultsMs), 0.05);
    }
    expect(r.phase).toBe('finished');
    expect(r.history).toHaveLength(5);
  });
});

describe('player history and stats summarizer', () => {
  it('computes competition rank, wins, round wins, and favorite game from saved snapshots', () => {
    const r = room();
    startMatch(r, NOW);
    closeVote(r, NOW + 8000);
    beginRound(r, NOW + 9200);
    r.players[0].eliminatedAt = NOW + 25000;
    r.players[1].eliminatedAt = NOW + 15000;
    finishRound(r, NOW + 25000);
    const snap = snapshot(r, NOW + 26000);
    const hostEntry = summarize(snap, 'host')!;
    const guestEntry = summarize(snap, 'guest')!;
    expect(hostEntry).toMatchObject({ rank: 1, score: 5, roundWins: 1, games: ['tiles'] });
    expect(guestEntry).toMatchObject({ rank: 2, score: 3, roundWins: 0, games: ['tiles'] });
    expect(summarize(snap, 'stranger')).toBeNull();
    const history = buildHistory([hostEntry]);
    expect(history.stats).toEqual({
      matches: 1,
      wins: 1,
      podiums: 1,
      points: 5,
      bestScore: 5,
      roundWins: 1,
      favorite: 'tiles',
    });
  });
});
