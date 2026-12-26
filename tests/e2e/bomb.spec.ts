import { test, expect } from '@playwright/test';

test('Bomb Rush transfers once on both screens and eliminates the last holder', async ({
  browser,
}, info) => {
  const host = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const guest = await browser.newPage();
  const assets: string[] = [];
  host.on('request', (r) => assets.push(r.url()));
  const inputs: string[] = [];
  host.on('websocket', (socket) =>
    socket.on('framesent', ({ payload }) => {
      if (typeof payload === 'string' && payload.startsWith('42["input",')) inputs.push(payload);
    }),
  );
  try {
    await guest.addInitScript(() =>
      localStorage.setItem('chaos.settings', JSON.stringify({ graphics: 'full', crowd: false })),
    );
    await host.addInitScript(() => {
      const clicks: number[] = [];
      Object.assign(window, { fuseSounds: clicks });
      AudioParam.prototype.setValueAtTime = new Proxy(AudioParam.prototype.setValueAtTime, {
        apply(target, param, args) {
          if (args[0] === 1420 || args[0] === 1830) clicks.push(args[0]);
          return Reflect.apply(target, param, args);
        },
      });
    });
    await host.addInitScript(() =>
      localStorage.setItem('chaos.settings', JSON.stringify({ graphics: 'lite' })),
    );
    for (const [page, name] of [
      [host, 'فلفل'],
      [guest, 'لوز'],
    ] as const) {
      await page.goto('/');
      await page.getByRole('button', { name: 'ماتش سريع', exact: true }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('اسمك في الأوضة').fill(name);
      await dialog.getByRole('button', { name: 'ماتش سريع', exact: true }).click();
      await expect(page).toHaveURL(/\/room\/[A-Z2-9]{6}/);
    }
    await host.getByRole('button', { name: 'الألعاب الأصلية (٦)', exact: true }).click();
    await expect(guest.locator('.playlist-count')).toHaveText('6/6');
    await host.getByRole('button', { name: 'القنبلة الموقوتة', exact: true }).click();
    await expect(guest.locator('.playlist-count')).toHaveText('1/6');
    for (const page of [host, guest])
      await page.getByRole('button', { name: 'أنا جاهز', exact: true }).click();
    await host.getByRole('button', { name: 'ابدأ الفوضى', exact: true }).click();
    for (const page of [host, guest]) {
      await expect(page.locator('canvas[data-arena=bomb]')).toHaveAttribute(
        'data-phase',
        'playing',
        { timeout: 26000 },
      );
      await expect(page.locator('[data-fuse]')).toHaveCount(1);
      await expect(page.locator('[data-bomb-holder]')).toHaveCount(1);
    }
    await expect(host.locator('canvas[data-arena=bomb]')).toHaveAttribute('data-quality', 'lite');
    const owner = await host.locator('[data-bomb-holder]').getAttribute('data-bomb-holder');
    const target = owner === '0' ? '1' : '0';
    const sender = owner === '0' ? host : guest,
      key = owner === '0' ? 'ArrowRight' : 'ArrowLeft';
    await host.screenshot({ path: info.outputPath('bomb-phone.png'), scale: 'css' });
    await sender.keyboard.down(key);
    await expect(sender.locator('[data-bomb-holder]')).toHaveAttribute('data-bomb-holder', target, {
      timeout: 3300,
    });
    await sender.keyboard.up(key);
    for (const page of [host, guest]) {
      await expect(page.locator('[data-event=pass]')).toContainText(
        owner === '0' ? /فلفل.*مرّر القنبلة.*لوز/ : /لوز.*مرّر القنبلة.*فلفل/,
      );
    }
    await host.screenshot({ path: info.outputPath('pass.png'), scale: 'css' });
    for (const page of [host, guest])
      await expect(page.locator('[data-bomb-holder]')).toHaveAttribute('data-bomb-holder', target);
    await Promise.all(
      [host, guest].map(async (page, i) => {
        await page.locator('[data-bomb-replay]').waitFor({ timeout: 11500 });
        await expect(page.locator('[data-bomb-replay]')).toContainText(
          owner === '0' ? 'لوز' : 'فلفل',
        );
        await page.waitForTimeout(615);
        await page.screenshot({
          path: info.outputPath(i ? 'blast-full.png' : 'blast-lite.png'),
          scale: 'css',
        });
      }),
    );
    const sounds = () =>
      host.evaluate(
        () => (window as Window & typeof globalThis & { fuseSounds: number[] }).fuseSounds,
      );
    const events = await sounds();
    expect(events).toContain(1420);
    expect(events).toContain(1830);
    for (const page of [host, guest]) {
      await expect(page.locator('.round-overlay [data-first=true]')).toContainText(
        owner === '0' ? 'فلفل' : 'لوز',
      );
      await expect(page.locator('.round-overlay [data-first=true] [data-passes]')).toHaveAttribute(
        'data-passes',
        '1',
      );
    }
    expect(await sounds()).toEqual(events);
    await expect(host.locator('[data-mvp]')).toContainText(/تمريرات [١1]/, { timeout: 8000 });
    const inputCount = inputs.length;
    await host.locator('[data-watch-clip]').tap();
    await expect(host.locator('dialog[data-highlight] [data-event=pass]')).toBeVisible();
    expect(
      await host.locator('dialog[data-highlight]').evaluate((d) => d.scrollHeight - d.clientHeight),
    ).toBeLessThanOrEqual(1);
    expect(assets.filter((u) => u.includes('/crowd/')).length).toBe(2);
    expect(
      await guest.evaluate(() =>
        performance.getEntriesByType('resource').some((e) => e.name.includes('/crowd/')),
      ),
    ).toBe(false);
    await host.waitForTimeout(1600);
    await host.screenshot({ path: info.outputPath('bomb-clip.png'), scale: 'css' });
    await host.setViewportSize({ width: 390, height: 844 });
    await expect(host.locator('dialog[data-highlight]')).toBeInViewport({ ratio: 0.99 });
    await host.screenshot({ path: info.outputPath('portrait-clip.png'), scale: 'css' });
    await host.locator('dialog[data-highlight]').getByRole('button', { name: 'إغلاق' }).tap();
    await expect(host.locator('dialog[data-highlight]')).toHaveCount(0);
    expect(inputs).toHaveLength(inputCount);
    await host.screenshot({
      path: info.outputPath('portrait-results.png'),
      fullPage: true,
      scale: 'css',
    });
    expect(assets.some((u) => /jolt-physics|bomb\.glb|arena-fx\/relay\.webp/.test(u))).toBe(false);
  } finally {
    await Promise.all([host.close(), guest.close()]);
  }
});

test('Bomb Rush solo on Canvas keeps playing after the first explosion', async ({ page }, info) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
      apply(target, canvas, args) {
        return String(args[0]).includes('webgl') ? null : Reflect.apply(target, canvas, args);
      },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'جرّب لوحدك — القنبلة الموقوتة' }).click();
  await expect(page.locator('.phaser-mount canvas')).toBeVisible();
  await expect(page.locator('[data-fuse]')).toBeVisible({ timeout: 25000 });
  await expect(page.locator('.player-label')).toHaveCount(4);
  await page.screenshot({ path: info.outputPath('bomb-canvas.png') });
  await expect(page.locator('.player-label')).toHaveCount(3, { timeout: 12000 });
  await expect(page.locator('[data-bomb-replay]')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('blast-canvas.png') });
  await expect(page.locator('[data-bomb-holder]')).toHaveCount(1);
  await expect(page.locator('main[data-arena=bomb]')).toHaveAttribute(
    'data-match-phase',
    'playing',
  );
});

test('Bomb Rush respects mute and reduced motion through the final result', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem(
      'chaos.settings',
      JSON.stringify({ sound: false, music: false, graphics: 'full' }),
    );
    AudioParam.prototype.setValueAtTime = new Proxy(AudioParam.prototype.setValueAtTime, {
      apply(target, param, args) {
        if ([1420, 1830, 168].includes(args[0])) document.documentElement.dataset.bombSound = 'yes';
        return Reflect.apply(target, param, args);
      },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'جرّب لوحدك — القنبلة الموقوتة' }).click();
  await expect(page.locator('[data-fuse]')).toBeVisible({ timeout: 25000 });
  await page.evaluate(() => {
    const watcher = new MutationObserver(() => {
      if (document.querySelector('[data-bomb-replay]'))
        document.documentElement.dataset.replayed = 'yes';
    });
    watcher.observe(document.body, { childList: true, subtree: true });
  });
  await expect(page.locator('.round-overlay [data-first=true]')).toBeVisible({ timeout: 32000 });
  await expect(page.locator('html')).not.toHaveAttribute('data-replayed', 'yes');
  await expect(page.locator('html')).not.toHaveAttribute('data-bomb-sound', 'yes');
});
