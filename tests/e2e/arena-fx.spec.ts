import { test, expect } from '@playwright/test';

test.use({
  viewport: { width: 844, height: 390 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
});

const games = ['tiles', 'batteries', 'doors', 'zone'];
for (const [mode, game] of [
  ['lite', 'tiles'],
  ['reduced', 'tiles'],
  ...games.map((game) => ['full', game]),
]) {
  test('phone arena assets in ' + mode + ' ' + game, async ({ page }, testInfo) => {
    const requests: string[] = [];
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => requests.push(new URL(request.url()).pathname));
    await page.addInitScript(
      (graphics) => {
        localStorage.setItem(
          'chaos.settings',
          JSON.stringify({ graphics, sound: false, music: false }),
        );
      },
      mode === 'lite' ? 'lite' : 'full',
    );
    await page.emulateMedia({ reducedMotion: mode === 'reduced' ? 'reduce' : 'no-preference' });
    await page.goto('/');
    await page.locator('.status-online').first().waitFor();
    const i = games.indexOf(game);
    const finish = page.waitForResponse((r) => r.url().endsWith('/arena-fx/' + game + '.webp'));
    await page
      .getByRole('button', { name: /^جرّب لوحدك —/ })
      .nth(i)
      .click();
    expect((await finish).ok()).toBe(true);
    const view = page.locator('canvas[data-arena="' + (game === 'tiles' ? 'skyfall' : game) + '"]');
    await expect(view).toHaveAttribute('data-quality', mode === 'lite' ? 'lite' : 'full');
    await expect(view).toHaveAttribute('data-phase', 'playing', { timeout: 25000 });
    if (mode === 'lite')
      expect(await view.evaluate((el) => (el as HTMLCanvasElement).width)).toBeLessThanOrEqual(800);
    await page.screenshot({ path: testInfo.outputPath(game + '.png'), scale: 'css' });
    expect(requests.includes('/arena-fx/relay.webp')).toBe(mode === 'full');
    expect(requests.some((path) => /effekseer|fastnoise|material_maker/i.test(path))).toBe(false);
    expect(errors).toEqual([]);
  });
}
