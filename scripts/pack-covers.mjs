import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
for (const stage of ['skyfall', 'batteries', 'doors', 'zone']) {
  const folder = stage === 'skyfall' ? 'skyfall' : 'arenas';
  const file = new URL('../art/' + folder + '/' + stage + '.png', import.meta.url);
  const target = new URL('../art/previews/' + stage + '.webp', import.meta.url);
  await sharp(fileURLToPath(file))
    .resize({ width: 1080, withoutEnlargement: true })
    .webp({ quality: 88 })
    .toFile(fileURLToPath(target));
}
