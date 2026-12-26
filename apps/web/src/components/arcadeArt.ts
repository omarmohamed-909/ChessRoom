import {
  BEAM_HALF_GAP,
  BRIDGE_HALF_WIDTH,
  COIN_SLOTS,
  ICE_RADIUS,
  METEOR_HIT,
  METEOR_WARN,
  RACE_GATES,
  icePad,
  laserField,
  meteorField,
  raceBridge,
  raceSaw,
  type Snapshot,
} from '@chaos/shared';

export type Shape = 'bar' | 'glow' | 'disk' | 'ring' | 'stone' | 'coin' | 'shard';
export type Paint = (
  shape: Shape,
  color: number,
  x: number,
  y: number,
  height: number,
  width: number,
  depth: number,
  thickness: number,
  angle?: number,
) => void;
export type Field = Pick<
  Snapshot,
  'game' | 'coins' | 'stormSeed' | 'players' | 'phaseStartedAt'
> & { rule: number };

// All dimensions are in board units. The low-power renderer draws the same
// collision markers, even when optional lighting and particles are off.
export function drawField(draw: Paint, field: Field, ms: number, lite: boolean) {
  const { game, rule } = field;
  const t = lite ? 0 : ms / 1000;
  if (game === 'laser') {
    for (const beam of laserField(ms, rule)) {
      const { pos, gap, warning, vertical } = beam;
      const length = vertical ? 8 : 12;
      for (let side = 0; side < 2; side++) {
        const start = side ? gap + BEAM_HALF_GAP : 0;
        const end = side ? length : gap - BEAM_HALF_GAP;
        const center = (start + end) / 2;
        const x = vertical ? pos : center,
          y = vertical ? center : pos;
        const hue = warning ? 0xffb329 : 0xff195e;
        draw(
          'glow',
          hue,
          x,
          y,
          0.05,
          vertical ? 0.24 : end - start,
          vertical ? end - start : 0.24,
          0.04,
        );
        if (!warning) {
          draw(
            'glow',
            0xff5782,
            x,
            y,
            0.27,
            vertical ? 0.125 : end - start,
            vertical ? end - start : 0.125,
            0.13,
          );
          draw(
            'glow',
            0xfff4fe,
            x,
            y,
            0.35,
            vertical ? 0.057 : end - start,
            vertical ? end - start : 0.057,
            0.045,
          );
        }
        const edge = side ? start : end;
        const px = vertical ? pos : edge,
          py = vertical ? edge : pos;
        draw('bar', 0x192343, px, py, 0.2, 0.36, 0.36, 0.41);
        draw('disk', 0x7affaa, px, py, 0.44, 0.26, 0.26, 0.06);
        const emitter = side ? length : 0;
        draw(
          'bar',
          0x7e42cc,
          vertical ? pos : emitter,
          vertical ? emitter : pos,
          0.29,
          0.52,
          0.52,
          0.56,
        );
        draw(
          'disk',
          hue,
          vertical ? pos : emitter,
          vertical ? emitter : pos,
          0.58,
          0.37,
          0.37,
          0.08,
        );
      }
      draw(
        'glow',
        0x5aff9a,
        vertical ? pos : gap,
        vertical ? gap : pos,
        0.028,
        vertical ? 0.065 : BEAM_HALF_GAP * 1.68,
        vertical ? BEAM_HALF_GAP * 1.68 : 0.065,
        0.012,
      );
    }
  } else if (game === 'racing') {
    for (const [index, x] of RACE_GATES.entries()) {
      const { y, half } = raceBridge(ms, rule, index);
      const w = BRIDGE_HALF_WIDTH * 2;
      draw('glow', 0xe73913, x, 4, 0.014, w, 8, 0.02);
      for (let i = 0; i < 17; i++) {
        const y1 = ((i * 1.23 + t * 0.41) % 7.9) + 0.05;
        draw(
          'glow',
          i % 2 ? 0xff811b : 0xffc22d,
          x + 0.48 * Math.cos(i * 3.47 + t),
          y1,
          0.035,
          0.6 + 0.35 * Math.sin(i * 1.8 + t),
          0.12,
          0.012,
        );
      }
      draw('bar', 0x183245, x, y, 0.087, w + 0.04, half * 2, 0.11);
      draw('glow', 0x2c9ca7, x, y, 0.15, w, half * 2 - 0.12, 0.02);
      for (const side of [-1, 1]) {
        draw('glow', 0x80fff0, x, y + side * (half - 0.06), 0.18, w, 0.12, 0.09);
        draw('glow', 0xe2fff6, x, y + side * 0.17, 0.18, 0.57, 0.11, 0.04, side * 0.65);
      }
      for (const d of [-0.72, 0.72]) draw('bar', 0x24586b, x + d, y, 0.17, 0.09, half * 1.67, 0.03);
    }
    const y = raceSaw(ms);
    draw('bar', 0x180d26, 6, 4, 0.02, 0.14, 8, 0.03);
    draw('disk', 0xff4234, 6, y, 0.18, 1.2, 1.2, 0.3);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + t * 4;
      draw(
        'glow',
        0xffedd0,
        6 + 0.54 * Math.cos(a),
        y + 0.54 * Math.sin(a),
        0.19,
        0.24,
        0.23,
        0.26,
        -a - 0.55,
      );
    }
    draw('disk', 0x4a041a, 6, y, 0.36, 0.69, 0.69, 0.04);
    draw('disk', 0xffba26, 6, y, 0.39, 0.39, 0.39, 0.04);
    for (let i = 0; i < 20; i++)
      for (let c = 0; c < 2; c++)
        draw(
          'glow',
          (c + i) % 2 ? 0x151325 : 0xfff4c9,
          11.45 + 0.21 * c,
          0.2 + i * 0.4,
          0.02,
          0.21,
          0.4,
          0.03,
        );
  } else if (game === 'coins') {
    for (const [i, slot] of COIN_SLOTS.entries()) {
      const { x, y } = slot;
      const active = !!((field.coins ?? 4095) & (1 << i));
      draw('disk', 0x122738, x, y, 0.015, 0.94, 0.94, 0.026);
      draw('ring', active ? 0xf0b324 : 0x417785, x, y, 0.044, 0.83, 0.83, 0.02);
      if (!active) continue;
      const h = 0.52 + 0.07 * Math.sin(t * 3 + i);
      const angle = t * 1.75 + i * 2.3;
      draw('coin', 0xffa313, x, y, h, 0.73, 0.16, 0.73, angle);
      draw('coin', 0xffef71, x, y, h, 0.55, 0.185, 0.55, angle);
      draw('bar', 0xfa9b10, x, y, h, 0.17, 0.2, 0.33, angle);
      if (!lite) draw('shard', 0xfff7c4, x + 0.31 * Math.cos(angle), y, 0.9, 0.085, 0.085, 0.18);
    }
    for (const p of field.players)
      if (p.alive && p.trapUntil > field.phaseStartedAt + ms)
        draw('ring', 0x57ffff, p.x, p.y, 0.04, 1.16, 1.16, 0.01);
  } else if (game === 'ice') {
    const pad = icePad(ms, rule);
    const active = field.players.some(
      (p) => p.alive && Math.hypot(p.x - pad.x, p.y - pad.y) <= ICE_RADIUS,
    );
    const d = 2 * ICE_RADIUS;
    draw('disk', active ? 0x29b298 : 0x166cd4, pad.x, pad.y, 0.035, d, d, 0.04);
    draw('ring', active ? 0xcaff75 : 0xb5fcff, pad.x, pad.y, 0.063, d, d, 0.012);
    draw('ring', 0x73fbff, pad.x, pad.y, 0.065, d * 0.86, d * 0.86, 0.012);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + t * 0.32;
      draw(
        'glow',
        0xe7ffff,
        pad.x + 0.45 * Math.cos(a),
        pad.y + 0.45 * Math.sin(a),
        0.067,
        0.9,
        0.075,
        0.019,
        -a,
      );
      draw(
        'shard',
        0xd0ffff,
        pad.x + 1.28 * Math.cos(a),
        pad.y + 1.28 * Math.sin(a),
        0.14,
        0.17,
        0.17,
        0.25,
      );
    }
  } else if (game === 'meteors') {
    for (const m of meteorField(ms, rule, field.stormSeed ?? 1)) {
      const d = m.radius * 2,
        progress = Math.min(1, m.age / METEOR_WARN);
      draw('disk', m.hot ? 0xf53a1b : 0x7f294a, m.x, m.y, 0.018, d, d, 0.018);
      draw('ring', m.hot ? 0xffe188 : 0xff9448, m.x, m.y, 0.04, d, d, 0.01);
      if (!m.hot) {
        const inner = Math.max(0.07, 1 - progress);
        draw('ring', 0xffe9a9, m.x, m.y, 0.05, d * inner, d * inner, 0.01);
        for (const a of [0, Math.PI / 2])
          draw('glow', 0xffd080, m.x, m.y, 0.075, 0.63, 0.077, 0.035, a);
      }
      const lift = 1 - progress * progress;
      const x = m.x + 0.94 * lift,
        h = 0.38 + lift * 3.2;
      draw('stone', 0x6e2f3d, x, m.y, h, 0.88, 0.88, 0.94, t * 2);
      if (!m.hot) draw('shard', 0xff8830, x + 0.1, m.y, h + 0.55, 0.5, 0.48, 1.55);
      const k = m.hot ? (m.age - METEOR_WARN) / METEOR_HIT : 0;
      if (!lite)
        for (let i = 0; i < 5; i++) {
          const a = i * 1.257;
          const r = 0.38 + k * m.radius;
          draw(
            'shard',
            i % 2 ? 0xff672a : 0xffcf51,
            x + r * Math.cos(a),
            m.y + r * Math.sin(a),
            h + (m.hot ? Math.sin(k * Math.PI) * 0.58 : 0.09),
            0.15,
            0.15,
            0.28,
            a,
          );
        }
    }
  }
}
