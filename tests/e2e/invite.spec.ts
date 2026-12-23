import { expect, test } from '@playwright/test';

test('a phone can share the current room and cancel without copying it', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', {
        value: async (data: ShareData) => {
          document.body.dataset.shared = data.url;
          throw new DOMException('Share dismissed', 'AbortError');
        },
      });
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (text: string) => {
            document.body.dataset.copied = text;
          },
        },
      });
    });
    await page.goto('/');
    const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
    await click('افتح أوضة');
    await page.getByLabel('اسمك في الأوضة').fill('ليلى');
    await click('يلا نبدأ');
    await expect(page).toHaveURL(/\/room\/[A-Z2-9]{6}/);
    await click('شارك لينك الأوضة');
    await expect(page.locator('body')).toHaveAttribute('data-shared', page.url());
    await expect(page.locator('body')).not.toHaveAttribute('data-copied');
    await click('انسخ الدعوة');
    await expect(page.locator('body')).toHaveAttribute('data-copied', page.url());
    await click('ضيف بوت');
    await expect(page.locator('.ready-summary')).toContainText('دوس «أنا جاهز»');
    await click('أنا جاهز');
    await expect(page.locator('.ready-summary')).toHaveAttribute('data-ready', 'true');
    await expect(page.getByRole('button', { name: 'ابدأ الفوضى' })).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
  } finally {
    await page.close();
  }
});
