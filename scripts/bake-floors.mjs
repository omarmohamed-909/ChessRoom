// Combine the three Material Maker masks with seeded wear and arena-specific inlays.
import FastNoiseLite from 'fastnoise-lite';
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const out = 'apps/web/public/arena-fx';
await mkdir(out, { recursive: true });
const masks = await sharp('art/arena-fx/finish_albedo.png')
  .removeAlpha()
  .resize(256, 256)
  .raw()
  .toBuffer();
const noise = new FastNoiseLite(707);
noise.SetFrequency(0.043);
noise.SetFractalType(FastNoiseLite.FractalType.FBm);
noise.SetFractalOctaves(3);

const line = (v, width) => (Math.abs(v) < width ? 1 : 0);
for (const kind of ['tiles', 'doors', 'batteries', 'zone']) {
  const pixels = Buffer.alloc(256 * 256 * 3);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const i = 3 * (x + 256 * y);
      const scratch = masks[i] / 255,
        vein = masks[i + 1] / 255,
        grain = masks[i + 2] / 255;
      const u = Math.abs((x - 127.5) / 128),
        v = Math.abs((y - 127.5) / 128);
      const edge = Math.max(u, v);
      const n = noise.GetNoise(x, y);
      let value, accent, tint;
      if (kind === 'tiles') {
        // Chamfered inset with four short cyan alignment marks.
        const rim = Math.max(edge, (u + v) * 0.57);
        value = 246 + n * 13 - scratch * 38 - 52 * line(rim - 0.87, 0.024) - 23 * (rim > 0.89);
        accent = line(edge - 0.75, 0.035) * (Math.min(u, v) < 0.19);
        tint = [122, 241, 255];
      } else if (kind === 'batteries') {
        const rail = Math.abs(v - 0.58 + Math.max(0, u - 0.57) * 1.8);
        value =
          241 +
          n * 18 -
          scratch * 65 -
          42 * line(edge - 0.9, 0.026) -
          73 * (rail < 0.068 && u < 0.78);
        accent = (rail < 0.033 && u < 0.72) || Math.hypot((u - 0.74) * 2, v - 0.27) < 0.09;
        tint = [255, 173, 91];
      } else if (kind === 'doors') {
        const diamond = u + v;
        value = 222 + grain * 37 + n * 19 - 24 * (vein < 0.045) - 39 * line(edge - 0.86, 0.019);
        accent = line(diamond - 1.28, 0.03) * (edge < 0.86) || line(diamond - 0.19, 0.032);
        tint = [255, 195, 105];
      } else {
        const wave = Math.sin(9 * u + grain * 2 + n * 1.3 + v * 3);
        value = 224 + 20 * wave + 30 * n + grain * 18 - 24 * (vein < 0.07);
        accent = wave > 0.92 && u < 0.93 && v < 0.85;
        tint = [171, 196, 255];
      }
      for (let c = 0; c < 3; c++)
        pixels[i + c] = accent ? tint[c] : Math.max(0, Math.min(255, value));
    }
  const size = kind === 'batteries' || kind === 'zone' ? [128, 64] : [96, 96];
  const info = await sharp(pixels, { raw: { width: 256, height: 256, channels: 3 } })
    .resize(...size, { fit: 'fill' })
    .webp({ quality: 88 })
    .toFile(out + '/' + kind + '.webp');
  console.log(kind, info.size);
}
