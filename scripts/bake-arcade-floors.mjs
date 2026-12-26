// Bake the Material Maker channels from scripts/bake-material.mjs into the five boards offline.
import FastNoiseLite from 'fastnoise-lite';
import sharp from 'sharp';

const w = 768,
  h = 512;
const masks = await sharp('art/arena-fx/finish_albedo.png')
  .removeAlpha()
  .resize(256, 256)
  .raw()
  .toBuffer();
const noise = new FastNoiseLite(1171);
noise.SetNoiseType(FastNoiseLite.NoiseType.OpenSimplex2);
noise.SetFrequency(0.009);
noise.SetFractalType(FastNoiseLite.FractalType.FBm);
noise.SetFractalOctaves(4);
const themes = {
  laser: [
    [35, 29, 82],
    [107, 70, 177],
    [76, 220, 255],
  ],
  racing: [
    [61, 38, 53],
    [129, 73, 78],
    [255, 170, 71],
  ],
  coins: [
    [19, 47, 70],
    [34, 113, 111],
    [255, 203, 91],
  ],
  ice: [
    [44, 83, 149],
    [108, 193, 223],
    [207, 250, 255],
  ],
  meteors: [
    [49, 36, 62],
    [116, 78, 98],
    [242, 123, 75],
  ],
};
for (const [kind, [base, light, accent]] of Object.entries(themes)) {
  const data = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = ((y % 256) * 256 + (x % 256)) * 3;
      const scratches = masks[i] / 255,
        vein = masks[i + 1] / 255,
        grain = masks[i + 2] / 255;
      const n = noise.GetNoise(x, y);
      const u = Math.abs((x % 64) - 32),
        v = Math.abs((y % 64) - 32);
      const radius = Math.hypot(x - w / 2, y - h / 2);
      let shade = 0.38 + 0.5 * n + 0.18 * grain - scratches * 0.29;
      let inlay = 0;
      if (kind === 'ice') {
        shade += 0.28 + 0.12 * Math.sin((x - y) / 24 + 4 * n);
        inlay = vein < 0.033 ? 0.42 : Math.abs(((x + y * 0.62) % 104) - 52) < 1.7 ? 0.11 : 0;
      } else if (kind === 'meteors') {
        shade += 0.29 * noise.GetNoise(x * 5, y * 5);
        inlay = vein < 0.047 && n > 0.09 ? 0.81 : 0;
      } else if (kind === 'coins') {
        shade +=
          Math.floor((x + y) / 64 + 8) % 2 === Math.floor((x - y) / 64 + 8) % 2 ? 0.07 : -0.07;
        inlay = Math.abs((radius % 102) - 10) < 1.3 || Math.abs(u + v - 32) < 0.95 ? 0.23 : 0;
      } else if (kind === 'racing') {
        shade += Math.floor(y / 64) % 2 ? 0.09 : -0.04;
        inlay =
          v > 30 && x % 34 < 18
            ? 0.59
            : Math.abs((x % 128) - 49 + v * 0.66) < 6 && v < 18
              ? 0.32
              : 0;
      } else {
        shade += Math.max(u, v) > 29 ? -0.29 : 0.13;
        inlay = u > 28 && v > 28 ? 0.76 : Math.max(u, v) > 30 ? 0.16 : 0;
      }
      shade = Math.max(0, Math.min(1, shade - 0.18 * (radius / 450) ** 2));
      for (let k = 0; k < 3; k++)
        data[3 * (y * w + x) + k] =
          (base[k] + (light[k] - base[k]) * shade) * (1 - inlay) + accent[k] * inlay;
    }
  const file = 'apps/web/public/arena-fx/' + kind + '.webp';
  const out = await sharp(data, { raw: { width: w, height: h, channels: 3 } })
    .resize(576, 384)
    .webp({ quality: 84 })
    .toFile(file);
  console.log(file, out.size);
}
