import { test, expect } from '@playwright/test';
import { CONFIG, expandFrame, PUSH_BODY_RADIUS } from '../../packages/shared/src/index';

test('phone Push Arena starts with an opponent, uses touch and never downloads Jolt', async ({
  browser,
}, info) => {
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  try {
    const assets: string[] = [];
    page.on('request', (r) => assets.push(r.url()));
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'hardwareConcurrency', { value: 4 });
      Object.defineProperty(navigator, 'deviceMemory', { value: 2 });
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'جرّب لوحدك — حلبة الدفع' }).click();
    const canvas = page.locator('canvas[data-arena=push]');
    await expect(canvas).toHaveAttribute('data-quality', 'lite');
    await expect(page.locator('.score-panel [data-connected=true]')).toHaveCount(2);
    await expect(canvas).toHaveAttribute('data-phase', 'playing', { timeout: 25000 });
    await page.screenshot({ path: info.outputPath('push-phone.png'), scale: 'css' });
    await page.locator('.touch-dash').tap({ timeout: 5000 });
    await expect(page.locator('.touch-dash')).toHaveAttribute('data-confirmed', 'true');
    expect(
      assets.some((url) => /jolt-physics|\/push\.glb|arena-fx\/(push|relay)\.webp/.test(url)),
    ).toBe(false);
  } finally {
    await page.close();
  }
});

test('Push Arena with two guests settles the same knockout on both screens', async ({
  browser,
}, info) => {
  const host = await browser.newPage({ hasTouch: true, viewport: { width: 844, height: 390 } }),
    guest = await browser.newPage();
  try {
    await guest.emulateMedia({ reducedMotion: 'reduce' });
    const assets: string[] = [];
    let distance = Infinity;
    host.on('websocket', (socket) => {
      socket.on('framereceived', ({ payload }) => {
        if (typeof payload !== 'string' || !payload.startsWith('42["frame",')) return;
        const frame = expandFrame(JSON.parse(payload.slice(2))[1]);
        if (frame.game !== 'push' || frame.phase !== 'playing') return;
        const [a, b] = frame.players;
        distance = Math.hypot(a.x - b.x, a.y - b.y);
      });
    });
    host.on('request', (request) => assets.push(new URL(request.url()).pathname));
    await host.addInitScript(() => {
      localStorage.setItem('chaos.settings', JSON.stringify({ graphics: 'full' }));
      localStorage.setItem('chaos.skin', 'ember');
      localStorage.setItem('chaos.flair', '11');
      Object.defineProperty(navigator, 'vibrate', {
        value: (ms: number) => {
          const root = document.documentElement;
          root.dataset.pulses = (root.dataset.pulses ?? '') + ms + ',';
          return true;
        },
      });
    });
    for (const [page, name] of [
      [host, 'شرارة'],
      [guest, 'برق'],
    ] as const) {
      await page.goto('/');
      await page.getByRole('button', { name: 'ماتش سريع', exact: true }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('اسمك في الأوضة').fill(name);
      await dialog.getByRole('button', { name: 'ماتش سريع', exact: true }).click();
      await expect(page).toHaveURL(/\/room\/[A-Z2-9]{6}/);
    }
    await host.getByRole('button', { name: 'حلبة الدفع', exact: true }).click();
    await expect(guest.locator('.playlist-count')).toContainText('1/6');
    for (const page of [host, guest])
      await page.getByRole('button', { name: 'أنا جاهز', exact: true }).click();
    await host.getByRole('button', { name: 'ابدأ الفوضى', exact: true }).click();
    for (const page of [host, guest])
      await expect(page.locator('canvas[data-arena=push]')).toHaveAttribute(
        'data-phase',
        'playing',
        { timeout: 25000 },
      );
    expect(assets).toContain('/arena-fx/relay.webp');
    await host.keyboard.down('ArrowRight');
    // Wait for the server to confirm dash range. Acceleration differs on ice
    // and the browser may start sending held input late under load.
    await expect.poll(() => distance, { intervals: [20], timeout: 5000 })
      .toBeLessThanOrEqual(2 * PUSH_BODY_RADIUS + CONFIG.dashDistance * 0.65);
    await host.keyboard.press('Space');
    await host.keyboard.up('ArrowRight');
    const replay = host.locator('[data-push-replay]');
    // Both cues are short-lived. Observe them together before capturing the replay.
    await Promise.all([
      expect(replay).toContainText('شرارة', { timeout: 5000 }),
      expect(guest.locator('[data-event=ko]')).toContainText(/شرارة.*طرد.*برق/, { timeout: 5000 }),
    ]);
    await expect(guest.locator('[data-push-replay]')).toHaveCount(0);
    // The round overlay expires on both clients while a slow runner captures the replay.
    await Promise.all([
      host.waitForTimeout(480).then(() => host.screenshot({ path: info.outputPath('push-replay.png') })),
      ...[host, guest].flatMap((page) => {
        const winner = page.locator('.round-overlay [data-first=true]');
        return [
          expect(winner).toContainText('شرارة'),
          expect(winner.locator('[data-ko]')).toHaveAttribute('data-ko', '1'),
        ];
      }),
    ]);
    await expect(host.locator('html')).toHaveAttribute('data-pulses', '18,');
    await host.screenshot({ path: info.outputPath('push-score.png') });
    await expect(host.locator('.results-page [data-first=true] [data-match-ko]')).toContainText(
      /طرد [١1]/,
    );
    for (const page of [host, guest]) {
      await expect(page.locator('[data-mvp]')).toContainText(/شرارة.*طرد [١1]/);
      await expect(page.locator('[data-mvp]')).toHaveAttribute('data-celebration', 'spin');
      await expect(page.locator('[data-watch-clip]')).toBeVisible();
    }
    await host.locator('[data-watch-clip]').click();
    const viewer = host.locator('dialog[data-highlight]');
    await expect(viewer.locator('[data-event=ko]')).toContainText(/شرارة.*طرد.*برق/);
    await viewer.getByRole('button', { name: 'إيقاف مؤقت' }).click();
    await viewer.getByRole('slider').press('End');
    await viewer.getByRole('button', { name: 'تشغيل' }).click();
    await host.waitForTimeout(1200);
    await host.screenshot({ path: info.outputPath('match-play.png') });
    await host.keyboard.press('Escape');
    await expect(viewer).toHaveCount(0);
    await host.screenshot({ path: info.outputPath('mvp.png'), fullPage: true });
    await expect(host.locator('.save-status')).toContainText(/محفوظة|اتحفظت/);
    await expect(host.locator('[data-match-xp]')).toHaveAttribute('data-match-xp', '40');
    await expect(guest.locator('[data-match-xp]')).toHaveAttribute('data-match-xp', '20');
    await host.locator('.results-page').getByRole('button', { name: 'إحصائياتك', exact: true }).click();
    await expect(host.getByRole('article').filter({ hasText: 'صقيع' })).toHaveAttribute('data-earned', 'true');
    await expect(host.locator('[data-goal=matches]')).toHaveAttribute('data-done', 'true');
    await expect(host.getByText(/افتح أوضة بكود وكمّل/)).toBeVisible();
  } finally {
    await Promise.all([host.close(), guest.close()]);
  }
});

test('Push Arena works on Canvas without WebGL', async ({ page }, info) => {
  await page.addInitScript(() => {
    localStorage.setItem('chaos.skin', 'orbit');
    localStorage.setItem('chaos.flair', '6');
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = new Proxy(get, {
      apply(target, canvas, args) {
        return String(args[0]).includes('webgl') ? null : Reflect.apply(target, canvas, args);
      },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'جرّب لوحدك — حلبة الدفع' }).click();
  await expect(page.locator('.phaser-mount canvas')).toBeVisible();
  await expect(page.locator('main[data-arena=push]')).toHaveAttribute(
    'data-match-phase',
    'playing',
    { timeout: 25000 },
  );
  await page.screenshot({ path: info.outputPath('push-canvas.png') });
});
