import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const url = new URL('../../docs/beta-log.html', import.meta.url).href;
const key = 'chaos.beta.log.v1';

test('the offline playtest log separates groups, versions, blocked attempts and actual rematches', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(url);
  const field = (name: string) => page.locator(`[name="${name}"]`);
  const save = async (number: number) => {
    await field('human').check();
    await page.getByRole('button', { name: 'سجّل المحاولة' }).click();
    await expect(page.locator('ol li')).toHaveCount(number);
    await expect(field('human')).not.toBeChecked();
  };
  await field('build').fill('abcd234');
  await field('devices').selectOption('Android وiPhone');
  await field('network').selectOption('واي فاي وبيانات موبايل');
  await field('opened').fill('1');
  await field('joined').fill('0');
  await field('outcome').selectOption('blocked');
  await field('obstacle').selectOption('دخول الأوضة');
  await field('note').fill('الدعوة انتهت');
  await save(1);
  await expect(page.locator('#completion')).toHaveText('—');
  await expect(page.locator('#unassisted')).toHaveText('0% · 0/1');

  await field('group').selectOption('');
  await field('players').selectOption('4');
  await field('opened').fill('3');
  await field('joined').fill('4');
  expect(
    await field('joined').evaluate((el) => (el as HTMLInputElement).validity.rangeOverflow),
  ).toBe(true);
  await field('joined').fill('3');
  await field('outcome').selectOption('ok');
  await field('help').selectOption('none');
  await field('bonus').selectOption('yes');
  await field('obstacle').selectOption('مفيش');
  await save(2);
  await expect(page.locator('#replayed')).toHaveText('0% · 0/2');
  await expect(page.locator('#unassisted')).toHaveText('50% · 1/2');
  await field('outcome').selectOption('ok');
  await field('obstacle').selectOption('مفيش');
  await field('replay').selectOption('voluntary');
  await save(3);
  await expect(page.locator('#replayed')).toHaveText('50% · 1/2');

  await field('group').selectOption('');
  await field('players').selectOption('6');
  await field('opened').fill('5');
  await field('joined').fill('5');
  await field('outcome').selectOption('ok');
  await field('help').selectOption('helped');
  await field('obstacle').selectOption('التصويت');
  await save(4);
  await field('outcome').selectOption('critical');
  await field('replay').selectOption('directed');
  await field('obstacle').selectOption('الاتصال والرجوع');
  await field('note').fill('فشل الرجوع');
  await save(5);
  await page.reload();
  await expect(page.locator('#count')).toHaveText('0 / 30');
  await expect(page.locator('#pilot')).toHaveText('3 / 5');
  await expect(page.locator('#completion')).toHaveText('75% · 3/4');
  await expect(page.locator('#replayed')).toHaveText('33% · 1/3');
  await expect(page.locator('#friction')).toContainText('دخول الأوضة، التصويت');
  await expect(page.locator('#friction')).not.toContainText('الاتصال والرجوع');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const download = page.waitForEvent('download');
  await page.locator('#download').click();
  const rows = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  expect(rows.map((row: { group: string }) => row.group)).toEqual([
    'G01',
    'G02',
    'G02',
    'G03',
    'G03',
  ]);
  expect(rows[1]).toMatchObject({ players: 4, opened: 3, joined: 3, bonus: 'yes' });
});

test('older attempts retain their streak without inflating the launch sample', async ({ page }) => {
  await page.goto(url);
  await page.evaluate((key) => {
    const row = { time: new Date().toISOString(), players: 2, build: 'abcdef1', outcome: 'ok' };
    localStorage.setItem(
      key,
      JSON.stringify([row, row, { ...row, build: 'abc1234', outcome: 'critical' }]),
    );
  }, key);
  await page.reload();
  await expect(page.locator('#count')).toHaveText('0 / 30');
  await page.locator('#scope').selectOption('abcdef1');
  await expect(page.locator('#count')).toHaveText('2 / 30');
  await expect(page.locator('#pilot')).toHaveText('0 / 5');
  await expect(page.locator('#completion')).toHaveText('—');
  await page.evaluate((key) => localStorage.setItem(key, 'broken'), key);
  await page.reload();
  await expect(page.locator('button[type=submit]')).toBeDisabled();
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe('broken');
});
