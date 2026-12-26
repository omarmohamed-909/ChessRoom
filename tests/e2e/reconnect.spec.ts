import { expect, test } from '@playwright/test';

test('mobile reconnect keeps the round, releases held input and accepts new steering', async ({
  browser,
}) => {
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  const inputs: number[] = [];
  let frames = 0;
  const matches = new Set<string>();
  page.on('websocket', (socket) => {
    socket.on('framesent', ({ payload }) => {
      if (typeof payload === 'string' && payload.startsWith('42["input",'))
        inputs.push(JSON.parse(payload.slice(2))[1].x);
    });
    socket.on('framereceived', ({ payload }) => {
      if (typeof payload !== 'string' || !payload.startsWith('42["frame",')) return;
      const state = JSON.parse(payload.slice(2))[1];
      if (state.phase === 'playing') {
        frames++;
        matches.add(state.matchId);
      }
    });
  });
  try {
    await page.goto('/');
    await page.locator('.status-online').waitFor();
    await page
      .getByRole('button', { name: /^جرّب لوحدك —/ })
      .nth(1)
      .tap();
    const arena = page.locator('main[data-arena=batteries]');
    await expect(arena).toHaveAttribute('data-match-phase', 'playing', { timeout: 30000 });
    await expect.poll(() => frames).toBeGreaterThan(2);
    const room = page.url();
    await page.keyboard.down('ArrowRight');
    await expect.poll(() => inputs.at(-1)).toBe(1);
    await page.context().setOffline(true);
    await expect(page.locator('.room-network')).toBeVisible();
    const last = frames;
    await page.context().setOffline(false);
    await expect(page.locator('.room-network')).toHaveCount(0, { timeout: 8000 });
    const sent = inputs.length;
    await expect.poll(() => frames).toBeGreaterThan(last + 6);
    expect(inputs.slice(sent)).not.toContain(1);
    expect(matches.size).toBe(1);
    await expect(page).toHaveURL(room);
    await page.keyboard.up('ArrowRight');
    await page.keyboard.down('ArrowLeft');
    await expect.poll(() => inputs.at(-1)).toBe(-1);
    await page.keyboard.up('ArrowLeft');
    await expect.poll(() => inputs.at(-1)).toBe(0);
  } finally {
    await page.close();
  }
});

test('repairs stale snapshots before reconnecting and restores the same lobby on a long stall', async ({
  page,
}) => {
  const connections: { requests: number }[] = [];
  let stall: 'none' | 'short' | 'long' = 'none';
  await page.routeWebSocket(/\/socket\.io\//, (client) => {
    const upstream = client.connectToServer();
    const connection = { requests: 0 };
    connections.push(connection);
    if (stall === 'long') stall = 'none';
    client.onMessage((message) => {
      if (String(message).startsWith('42["resync"')) {
        connection.requests++;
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
  // The language toggle is visible in the initial HTML before React handles clicks.
  await expect(page.locator('.status-online')).toBeVisible();
  await page.getByRole('button', { name: 'Switch language' }).click();
  await expect(page.getByRole('button', { name: 'Server connected' })).toBeVisible();
  await page.getByRole('button', { name: 'Create a room', exact: true }).click();
  await page.getByLabel('Your nickname').fill('Rana');
  await page.getByRole('button', { name: 'Let’s go' }).click();
  await expect(page).toHaveURL(/\/room\/[A-Z2-9]{6}/);
  const url = page.url();
  await expect(page.locator('.ready-summary')).toContainText('0/1');
  await expect.poll(() => connections.length).toBeGreaterThan(0);
  const initial = connections.length;
  // Both injected stalls target this socket. The replacement can request its
  // own update if its first lobby heartbeat takes longer than two seconds.
  const original = connections[initial - 1];
  stall = 'short';
  await page.getByRole('button', { name: 'I’m ready', exact: true }).click();
  await expect.poll(() => original.requests).toBe(1);
  await expect(page.locator('.ready-summary')).toContainText('1/1');
  expect(connections).toHaveLength(initial);
  stall = 'long';
  await expect.poll(() => connections.length).toBeGreaterThan(initial);
  await expect(page.getByText(/Connection lost/)).toHaveCount(0);
  await expect(page).toHaveURL(url);
  await expect(page.locator('.crew-slot.occupied')).toHaveCount(1);
  await expect(page.locator('.ready-summary')).toContainText('1/1');
  await page.getByRole('button', { name: 'Not ready', exact: true }).click();
  await expect(page.locator('.ready-summary')).toContainText('0/1');
  expect(original.requests).toBe(2);
  expect(connections).toHaveLength(initial + 1);
});
