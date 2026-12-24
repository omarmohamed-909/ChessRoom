import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { io, type Socket } from 'socket.io-client';
import type { Snapshot } from '../../packages/shared/src/index';

test('a 2–1 vote gives the minority one extra touch dash during cooldown', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  const peers: Socket[] = [];
  try {
    const api =
      baseURL === 'http://localhost:3100' ? 'http://localhost:4100' : 'http://localhost:4000';
    await page.addInitScript(() =>
      Object.defineProperty(document, 'fullscreenEnabled', { value: false }),
    );
    await page.goto('/');
    const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
    await click('افتح أوضة');
    await page.getByLabel('اسمك في الأوضة').fill('ليلى');
    await click('يلا نبدأ');
    await expect(page).toHaveURL(/\/room\/[A-Z2-9]{6}/);
    // Start on batteries to avoid tile elimination during the input assertions.
    await click('احذف الجولة 1');
    await expect(page.locator('.playlist-count')).toHaveText('3/5');
    const code = page.url().slice(-6);
    for (const name of ['Sam', 'Alex']) {
      const session = await fetch(api + '/api/session', { method: 'POST' });
      const cookie = session.headers.getSetCookie()[0].split(';')[0];
      const { id } = await session.json();
      const peer = io(api, { transports: ['websocket'], extraHeaders: { Cookie: cookie } });
      peers.push(peer);
      let seq = 0;
      peer.on('snapshot', (s: Snapshot) => {
        const player = s.players.find((p) => p.id === id);
        if (s.phase === 'vote' && player)
          peer.volatile.emit('input', {
            matchId: s.matchId,
            round: s.round,
            seq: ++seq,
            x: player.x < 8.5 ? 1 : 0,
            y: 0,
          });
      });
      for (const data of [
        { type: 'join', code, name, skin: 'classic' },
        { type: 'ready', ready: true },
      ]) {
        const result = await peer
          .timeout(5000)
          .emitWithAck('command', { id: randomUUID(), ...data });
        expect(result.ok).toBe(true);
      }
    }
    await click('أنا جاهز');
    await click('ابدأ الفوضى');
    await page.locator('.board-wrap[data-input-ready=true]').waitFor();
    await page.keyboard.down('ArrowLeft');
    await expect(page.locator('.vote-readout')).toHaveAttribute('data-choice', '0');
    await page.keyboard.up('ArrowLeft');
    await expect(page.locator('.vote-labels [data-side="1"] .vote-count')).toHaveText('2');
    await expect(page.locator('.reveal-overlay')).toContainText('إنت في الأقلية');
    const dash = page.locator('.touch-dash');
    await expect(dash).toHaveAttribute('data-bonus', 'held');
    await dash.tap();
    await expect(dash).toHaveAttribute('data-bonus', 'use');
    await expect(dash).toHaveAccessibleName('اندفاع إضافي');
    await dash.tap();
    await expect(dash).toHaveAttribute('data-confirmed', 'true');
    await expect(dash).not.toHaveAttribute('data-bonus');
    await expect(dash).toBeEnabled();
  } finally {
    peers.forEach((socket) => socket.disconnect());
    await page.close();
  }
});
