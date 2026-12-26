import { expect, test } from '@playwright/test';

test('mobile wardrobe previews, saves and broadcasts only the confirmed look', async ({
  browser,
}, info) => {
  const phone = await browser.newPage({
    viewport: { width: 360, height: 640 },
    isMobile: true,
    hasTouch: true,
  });
  const peer = await browser.newPage();
  const commands: string[] = [];
  const errors: string[] = [];
  try {
    phone.on('pageerror', (error) => errors.push(error.message));
    phone.on('websocket', (socket) =>
      socket.on('framesent', (frame) => {
        if (String(frame.payload).includes('"appearance"')) commands.push(String(frame.payload));
      }),
    );
    await phone.addInitScript(() =>
      localStorage.setItem('chaos.settings', JSON.stringify({ graphics: 'full' })),
    );
    await phone.goto('/');
    const dialog = phone.getByRole('dialog');
    const choose = (name: string) => dialog.getByRole('button', { name, exact: true });
    await phone.locator('.mobile-wardrobe').tap();
    await choose('مدار').tap();
    await expect(dialog.locator('[data-rendered] canvas')).toBeVisible();
    await phone.evaluate(() => document.fonts.ready);
    await phone.waitForTimeout(750);
    await phone.screenshot({ path: info.outputPath('wardrobe-phone.png') });
    const fits = async () => {
      const size = await dialog.evaluate((el) => [
        el.scrollWidth - el.clientWidth,
        el.scrollHeight - el.clientHeight,
      ]);
      expect(size).toEqual([0, 0]);
    };
    await fits();
    await choose('صقيع مقفول').tap();
    await expect(dialog.getByText(/Push Arena/)).toBeVisible();
    await expect(choose('مقفول')).toBeDisabled();
    await phone.setViewportSize({ width: 320, height: 568 });
    await fits();
    await phone.screenshot({ path: info.outputPath('small-phone.png') });
    await choose('الرقصات').tap();
    await choose('دوّامة').tap();
    await phone.setViewportSize({ width: 640, height: 360 });
    await fits();
    await phone.waitForTimeout(1150);
    await phone.screenshot({ path: info.outputPath('dance-landscape.png') });
    await choose('الاندفاع').tap();
    await choose('نبض').tap();
    await expect(dialog.locator('[data-trail=pulse]')).toBeVisible();
    await phone.setViewportSize({ width: 390, height: 844 });
    await fits();
    await phone.waitForTimeout(500);
    await phone.screenshot({ path: info.outputPath('dash-phone.png') });
    await choose('حفظ').tap();
    await expect(dialog).toHaveCount(0);
    await phone.reload();
    await phone.locator('.mobile-wardrobe').tap();
    await expect(choose('مدار')).toHaveAttribute('aria-pressed', 'true');
    await choose('الرقصات').tap();
    await expect(choose('دوّامة')).toHaveAttribute('aria-pressed', 'true');
    await choose('الاندفاع').tap();
    await expect(choose('نبض')).toHaveAttribute('aria-pressed', 'true');
    await choose('حفظ').tap();

    await phone.getByRole('button', { name: 'افتح أوضة', exact: true }).tap();
    await dialog.getByLabel('اسمك في الأوضة').fill('نور');
    await choose('يلا نبدأ').tap();
    await expect(phone).toHaveURL(/\/room\/[A-Z2-9]{6}/);
    await peer.goto('/');
    await peer.getByRole('button', { name: 'ادخل بكود', exact: true }).click();
    const join = peer.getByRole('dialog');
    await join.getByLabel('اسمك في الأوضة').fill('علي');
    await join.getByLabel('كود الأوضة').fill(phone.url().slice(-6));
    await join.locator('button[type=submit]').click();
    const other = peer.locator('.crew-slot').filter({ hasText: 'نور' });
    await expect(other.locator('[data-skin=orbit]')).toBeVisible();
    const wardrobe = phone.getByRole('button', { name: 'اختار شخصيتك', exact: true });
    await wardrobe.tap();
    await choose('شرارة').tap();
    await phone.keyboard.press('Escape');
    await expect(other.locator('[data-skin=orbit]')).toBeVisible();
    await wardrobe.tap();
    await expect(choose('مدار')).toHaveAttribute('aria-pressed', 'true');
    await choose('شرارة').tap();
    await choose('الرقصات').tap();
    await choose('نطّة').tap();
    await choose('الاندفاع').tap();
    await choose('مذنّب').tap();
    expect(commands).toHaveLength(0);
    await choose('حفظ').tap();
    await expect(other.locator('[data-skin=ember]')).toBeVisible();
    expect(commands).toHaveLength(1);
    expect(commands[0]).toContain('"flair":13');
    await phone.reload();
    await expect(phone.locator('.crew-slot [data-skin=ember]')).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await phone.close();
    await peer.close();
  }
});

test('lite wardrobe shows still poses and keeps locked previews out of saved preferences', async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    localStorage.setItem('chaos.settings', JSON.stringify({ graphics: 'lite', motion: true }));
    localStorage.setItem('chaos.flair', '90');
    localStorage.setItem('chaos.lang', 'en');
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Your character', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('[data-rendered] canvas')).toBeVisible();
  await dialog.getByRole('button', { name: 'Volt locked' }).click();
  await expect(dialog.getByText(/Bomb Rush/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Locked', exact: true })).toBeDisabled();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: info.outputPath('locked.png') });
  await dialog.getByRole('button', { name: 'Dances' }).click();
  await expect(dialog.getByRole('button', { name: 'Auto' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await dialog.getByRole('button', { name: 'Shuffle' }).click();
  await dialog.getByRole('button', { name: 'Dash' }).click();
  await dialog.getByRole('button', { name: 'Polar' }).click();
  expect(
    await dialog.locator('[data-trail=polar] svg').evaluate((el) => el.getAnimations().length),
  ).toBe(0);
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(
    await page.evaluate(() => [
      localStorage.getItem('chaos.skin'),
      localStorage.getItem('chaos.flair'),
    ]),
  ).toEqual(['sprout', '6']);
});
