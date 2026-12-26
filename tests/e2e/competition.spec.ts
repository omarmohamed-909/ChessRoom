import { test, expect } from '@playwright/test';

test('competition opens on a small phone, explains the ladder and keeps daily rewards server-side', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await page.getByRole('button', { name: 'السيرفر متصل' }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: info.outputPath('home.png') });
  await page.getByRole('button', { name: 'المنافسة', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('[data-tier=bronze]')).toBeVisible();
  await expect(dialog.locator('[data-total-xp]')).toHaveAttribute('data-total-xp', '0');
  await expect(dialog.locator('[data-goal][data-done=false]')).toHaveCount(3);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: info.outputPath('competition-ar.png') });
  await dialog.getByText('كل الرتب').click();
  await expect(dialog.getByText('ماستر', { exact: true })).toBeVisible();
  for (const width of [320, 390, 844, 1280]) {
    await page.setViewportSize({ width, height: width === 844 ? 390 : 790 });
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  }
  await page.screenshot({ path: info.outputPath('ladder.png') });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Switch language' }).click();
  await page.getByRole('button', { name: 'Competition', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'Bronze' })).toBeVisible();
  await expect(dialog.getByRole('heading', { name: /Daily challenges/ })).toBeVisible();
  await expect(dialog.getByRole('heading', { name: /Friends head-to-head/ })).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Server leaderboard' })).toBeVisible();
});

test('private match records reciprocal scores, XP and completed goals on both phones', async ({
  browser,
}, info) => {
  const host = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true });
  const friend = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  try {
    for (const page of [host, friend]) {
      await page.addInitScript(() =>
        localStorage.setItem(
          'chaos.settings',
          JSON.stringify({ graphics: 'lite', sound: false, motion: true }),
        ),
      );
      await page.goto('/');
      await page.getByRole('button', { name: 'السيرفر متصل' }).waitFor();
    }
    const open = host.getByRole('dialog');
    await host.getByRole('button', { name: 'افتح أوضة', exact: true }).click();
    await open.getByLabel('اسمك في الأوضة').fill('عمر');
    await open.getByRole('button', { name: 'يلا نبدأ' }).click();
    await expect(host).toHaveURL(/\/room\/[A-Z2-9]{6}/);
    const join = friend.getByRole('dialog');
    await friend.getByRole('button', { name: 'ادخل بكود', exact: true }).click();
    await join.getByLabel('اسمك في الأوضة').fill('نور');
    await join.getByLabel('كود الأوضة').fill(host.url().slice(-6));
    await join.locator('button[type=submit]').click();
    await expect(friend).toHaveURL(host.url());
    await host.getByRole('button', { name: 'حلبة الدفع', exact: true }).click();
    await expect(friend.locator('.playlist-count')).toContainText('1/6');
    for (const page of [host, friend])
      await page.getByRole('button', { name: 'أنا جاهز', exact: true }).click();
    await host.getByRole('button', { name: 'ابدأ الفوضى', exact: true }).click();
    await expect(host.locator('main[data-arena=push]')).toHaveAttribute(
      'data-match-phase',
      'playing',
      { timeout: 25000 },
    );
    // Walk out of the ring to give the other player an unambiguous win.
    await host.keyboard.down('ArrowLeft');
    await expect(host.locator('.round-overlay')).toBeVisible({ timeout: 12000 });
    await host.keyboard.up('ArrowLeft');
    for (const [page, other, award, result] of [
      [friend, 'عمر', 40, 'كسبت'],
      [host, 'نور', 20, 'خسرت'],
    ] as const) {
      const button = page.locator('[data-match-xp]');
      await expect(button).toHaveAttribute('data-match-xp', String(award), { timeout: 18000 });
      await button.click();
      const panel = page.getByRole('dialog');
      await expect(panel.locator('[data-goal=matches]')).toHaveAttribute('data-done', 'true');
      const xp = Number(await panel.locator('[data-total-xp]').getAttribute('data-total-xp'));
      expect(xp).toBeGreaterThanOrEqual(award + 10);
      await panel.locator('summary').filter({ hasText: other }).click();
      await expect(panel.getByText(result, { exact: true })).toBeVisible();
      await page.setViewportSize({ width: 390, height: 844 });
      await panel.evaluate((el) => {
        el.scrollTop = 0;
      });
      await page.screenshot({ path: info.outputPath('friends-' + award + '.png') });
      await page.setViewportSize({ width: 320, height: 568 });
      expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
      await page.keyboard.press('Escape');
      await button.click();
      await expect(panel.locator('[data-total-xp]')).toHaveAttribute('data-total-xp', String(xp));
    }
  } finally {
    await Promise.all([host.close(), friend.close()]);
  }
});
