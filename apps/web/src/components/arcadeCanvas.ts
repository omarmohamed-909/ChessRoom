import type { Snapshot } from '@chaos/shared';
import { drawField } from './arcadeArt';

export function drawArcadeCanvas(
  g: import('phaser').GameObjects.Graphics,
  state: Snapshot,
  ms: number,
  reduced: boolean,
) {
  drawField(
    (shape, color, x, y, height, width, depth, thickness, angle = 0) => {
      const cx = 96 + x * 64,
        cy = 44 + y * 64 - Math.max(0, height - 0.3) * 26;
      const w = width * 64,
        h = depth * 64;
      if (shape === 'ring') {
        g.lineStyle(3, color);
        g.strokeCircle(cx, cy, w * 0.5);
        return;
      }
      g.fillStyle(color);
      if (shape === 'bar' || shape === 'glow') {
        if (!angle) g.fillRect(cx - w / 2, cy - h / 2, w, h);
        else {
          const dx = (Math.cos(angle) * w) / 2,
            dy = (-Math.sin(angle) * w) / 2;
          g.lineStyle(Math.max(2, h), color);
          g.lineBetween(cx - dx, cy - dy, cx + dx, cy + dy);
        }
      } else if (shape === 'shard') {
        g.fillTriangle(cx - w / 2, cy + 3, cx + w / 2, cy + 3, cx, cy - thickness * 35);
      } else {
        g.fillCircle(cx, cy, w / 2);
        if (shape === 'stone') {
          g.lineStyle(4, 0xff9a43);
          g.strokeCircle(cx, cy, w * 0.5);
        }
      }
    },
    { ...state, rule: state.vote?.selected ?? 0 },
    ms,
    reduced,
  );
}
