import { copyFile, cp, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const next = 'apps/web/.next';
const app = join(next, 'server/app');
await mkdir('dist', { recursive: true });
await cp('apps/web/public', 'dist', { recursive: true, filter: path => !path.endsWith('.glb') });
await cp(join(next, 'static'), 'dist/_next/static', { recursive: true });
for (const page of ['index', 'privacy', 'terms', 'playground', 'playground/tiles']) {
  const target = page === 'index' ? 'dist' : join('dist', page);
  await mkdir(target, { recursive: true });
  await copyFile(join(app, page + '.html'), join(target, 'index.html'));
}
for (const path of ['icon.svg', 'manifest.webmanifest', 'apple-icon', 'opengraph-image']) {
  await copyFile(join(app, path + '.body'), join('dist', path));
}
