import { expect, test } from '@playwright/test';

test.use({
  viewport: { width: 844, height: 390 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 3,
});

test('low-end phone uses lite graphics and stops idle traffic under CPU throttling', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 4 });
    Object.defineProperty(navigator, 'deviceMemory', { value: 2 });
    Object.defineProperty(document, 'fullscreenEnabled', { value: false });
  });
  const inputs: number[] = [];
  page.on('websocket', (socket) =>
    socket.on('framesent', ({ payload }) => {
      if (typeof payload === 'string' && payload.startsWith('42["input",'))
        inputs.push(JSON.parse(payload.slice(2))[1].x);
    }),
  );
  await page.goto('/');
  await page.locator('.status-online').first().waitFor();
  await expect(page.locator('html')).toHaveAttribute('data-graphics', 'lite');
  await expect(page.locator('[data-sky-run] canvas')).toHaveCount(0);
  await page
    .getByRole('button', { name: /^جرّب لوحدك —/ })
    .nth(1)
    .click();
  const canvas = page.locator('.board-wrap canvas[data-arena=batteries]');
  await expect(canvas).toHaveAttribute('data-quality', 'lite');
  await expect(canvas).toHaveAttribute('data-phase', 'playing', { timeout: 25000 });
  // Exercise the input loop under load separately from shader loading and navigation.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.keyboard.down('ArrowRight');
  await expect.poll(() => inputs.filter((x) => x > 0).length).toBeGreaterThan(2);
  const moving = inputs.length;
  await page.waitForTimeout(1000);
  const held = inputs.length - moving;
  expect(held).toBeGreaterThan(2);
  expect(held).toBeLessThanOrEqual(13);
  await page.keyboard.up('ArrowRight');
  await expect.poll(() => inputs.at(-1)).toBe(0);
  const count = inputs.length;
  // Observe a full second of game traffic, well beyond the 250 ms input TTL.
  await page.waitForTimeout(1000);
  expect(inputs).toHaveLength(count);
  await expect(canvas).toHaveAttribute('data-phase', 'playing');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await cdp.detach();
  const settings = page.locator('.match-top').getByRole('button', { name: 'الإعدادات' });
  await settings.click();
  const quality = page.getByRole('combobox', { name: 'جودة الرسوم' });
  await expect(quality).toHaveValue('auto');
  await quality.selectOption('full');
  await expect(canvas).toHaveAttribute('data-quality', 'full');
  await quality.selectOption('lite');
  await expect(canvas).toHaveAttribute('data-quality', 'lite');
  await page.getByRole('switch', { name: 'عداد الأداء' }).check();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-performance]')).toHaveText(/\d+ FPS · Δ \d+ ms/);
  await page.locator('.touch-dash').tap();
  await expect(page.locator('.touch-dash')).toHaveAttribute('data-confirmed', 'true');
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('chaos.settings')!).graphics))
    .toBe('lite');
});
