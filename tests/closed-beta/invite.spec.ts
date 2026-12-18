import { test, expect } from '@playwright/test';

test('room links require a beta invite once per browser profile', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  await page.goto('/room/ABC234');
  const input = page.getByLabel('كود دعوة البيتا');
  await expect(input).toBeVisible();
  await expect(page.getByLabel('اسمك في الأوضة')).toHaveCount(0);
  await input.fill('wrong');
  await page.getByRole('button', { name: 'ادخل البيتا' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('الكود مش صحيح');
  await input.fill(process.env.BETA_INVITE_CODE!);
  await page.getByRole('button', { name: 'ادخل البيتا' }).click();
  await expect(page.getByLabel('اسمك في الأوضة')).toBeVisible();
  await expect(page).toHaveURL(/room\/ABC234/);
  await page.reload();
  await expect(page.getByLabel('اسمك في الأوضة')).toBeVisible();
  await expect(input).toHaveCount(0);
  const other = await browser.newPage();
  await other.goto('/');
  await expect(other.getByLabel('كود دعوة البيتا')).toBeVisible();
  await other.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(other.getByLabel('Beta invite code')).toBeVisible();
  await other.close();
  await page.close();
});
