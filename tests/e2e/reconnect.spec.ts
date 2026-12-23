import { expect, test } from '@playwright/test';

test('repairs stale snapshots before reconnecting and restores the same lobby on a long stall', async ({
  page,
}) => {
  let connections = 0;
  let requests = 0;
  let stall: 'none' | 'short' | 'long' = 'none';
  await page.routeWebSocket(/\/socket\.io\//, (client) => {
    const upstream = client.connectToServer();
    connections++;
    if (stall === 'long') stall = 'none';
    client.onMessage((message) => {
      if (String(message).startsWith('42["resync"')) {
        requests++;
        if (stall === 'short') stall = 'none';
      }
      upstream.send(message);
    });
    upstream.onMessage((message) => {
      if (stall !== 'none' && String(message).startsWith('42["snapshot"')) return;
      client.send(message);
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Switch language' }).click();
  await page.getByRole('button', { name: 'Create a room', exact: true }).click();
  await page.getByLabel('Your nickname').fill('Rana');
  await page.getByRole('button', { name: 'Let’s go' }).click();
  await expect(page).toHaveURL(/\/room\/[A-Z2-9]{6}/);
  const url = page.url();
  await expect(page.locator('.ready-summary')).toContainText('0/1');
  await expect.poll(() => connections).toBeGreaterThan(0);
  const initial = connections;
  stall = 'short';
  await page.getByRole('button', { name: 'I’m ready', exact: true }).click();
  await expect.poll(() => requests).toBe(1);
  await expect(page.locator('.ready-summary')).toContainText('1/1');
  expect(connections).toBe(initial);
  stall = 'long';
  await expect.poll(() => connections).toBeGreaterThan(initial);
  await expect(page.getByText(/Connection lost/)).toHaveCount(0);
  await expect(page).toHaveURL(url);
  await expect(page.locator('.crew-slot.occupied')).toHaveCount(1);
  await expect(page.locator('.ready-summary')).toContainText('1/1');
  await page.getByRole('button', { name: 'Not ready', exact: true }).click();
  await expect(page.locator('.ready-summary')).toContainText('0/1');
  expect(requests).toBe(2);
});
