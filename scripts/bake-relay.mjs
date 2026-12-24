// Render the original Effekseer burst offline. Only the grayscale atlas ships.
import { chromium } from 'playwright';
import { mkdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';

const tools = '.local-data/visual-tools/';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  const assets = new Map([
    ['/effekseer.js', ['application/javascript', 'webgl/effekseer.js']],
    ['/effekseer.wasm', ['application/wasm', 'webgl/effekseer.wasm']],
    ['/relay.efk', ['application/octet-stream', 'relay.efk']],
  ]);
  await page.route('**/*', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<script src="/effekseer.js"></script>',
      });
    const asset = assets.get(path);
    if (!asset) return route.abort();
    await route.fulfill({ contentType: asset[0], body: await readFile(tools + asset[1]) });
  });
  page.on('pageerror', console.error);
  await page.goto('http://localhost/');
  const data = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 192;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    if (!gl) throw Error('Missing WebGL2');
    await new Promise((resolve, reject) =>
      effekseer.initRuntime('/effekseer.wasm', resolve, reject),
    );
    const ctx = effekseer.createContext();
    ctx.init(gl, { instanceMaxCount: 128, squareMaxCount: 256 });
    let effect;
    await new Promise((resolve, reject) => {
      effect = ctx.loadEffect('/relay.efk', 1, resolve, reject);
    });
    ctx.setProjectionOrthographic(2.3, 2.3, 0.1, 20);
    ctx.setCameraLookAt(0, 0, 5, 0, 0, 0, 0, 1, 0);
    const handle = ctx.play(effect, 0, 0, 0);
    handle.setRandomSeed(707);
    const sheet = document.createElement('canvas');
    sheet.width = sheet.height = 384;
    const target = sheet.getContext('2d');
    target.fillRect(0, 0, 384, 384);
    for (let frame = 0; frame < 16; frame++) {
      const t = (frame + 1) / 16;
      const r = 0.15 + 0.85 * (1 - (1 - t) ** 2);
      handle.setScale(r, r, r);
      handle.setRotation(0, 0, t * 0.55);
      ctx.update(1);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      ctx.draw();
      target.globalAlpha = Math.min(1, (1 - t) * 1.65);
      target.drawImage(canvas, (frame % 4) * 96, Math.floor(frame / 4) * 96, 96, 96);
    }
    return sheet.toDataURL().split(',')[1];
  });
  const atlas = sharp(Buffer.from(data, 'base64'));
  const {
    channels: [channel],
  } = await atlas.stats();
  if (channel.max < 140 || channel.mean < 1 || channel.mean > 100) throw Error('Bad relay render');
  await mkdir('apps/web/public/arena-fx', { recursive: true });
  console.log(
    await atlas.removeAlpha().webp({ quality: 92 }).toFile('apps/web/public/arena-fx/relay.webp'),
  );
} finally {
  await browser.close();
}
