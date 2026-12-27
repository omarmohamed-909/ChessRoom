import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { io, type Socket } from 'socket.io-client';
import { expandFrame, teamTotals, type Snapshot } from '../../packages/shared/src/index';

test('phone host changes sides, plays 2v2 with bots and reopens the team lobby', async ({
  browser,
}, info) => {
  const phone = await browser.newPage({
    viewport: { width: 320, height: 670 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const tap = (name: string) => phone.getByRole('button', { name, exact: true }).tap();
  const errors: string[] = [];
  phone.on('pageerror', (err) => errors.push(err.message));
  try {
    await phone.addInitScript(() =>
      localStorage.setItem('chaos.settings', JSON.stringify({ graphics: 'lite', sound: false })),
    );
    await phone.goto('/');
    await tap('افتح أوضة');
    await phone.getByLabel('اسمك في الأوضة').fill('ليلى');
    await tap('يلا نبدأ');
    await tap('2v2');
    await expect(phone.locator('[data-team-size="2"]')).toBeVisible();
    for (let i = 2; i <= 4; i++) {
      await tap('ضيف بوت');
      await expect(phone.locator('[data-team-seat]')).toHaveCount(i);
    }
    await expect(phone.getByRole('button', { name: 'ضيف بوت' })).toHaveCount(0);
    const selected = phone.locator('[data-choose-team][aria-pressed="true"]');
    const before = await selected.getAttribute('data-choose-team');
    await phone.locator('[data-choose-team]:enabled').tap();
    await expect(selected).not.toHaveAttribute('data-choose-team', before!);
    await tap('توزيع عشوائي');
    for (const side of ['blue', 'orange'])
      await expect(phone.locator('[data-side=' + side + '] [data-team-seat]')).toHaveCount(2);
    const panel = phone.locator('[data-team-size="2"]');
    await panel.scrollIntoViewIfNeeded();
    expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await phone.screenshot({ path: info.outputPath('teams-phone.png') });
    const mine = await selected.getAttribute('data-choose-team');
    await tap('القنبلة الموقوتة');
    await tap('أنا جاهز');
    await phone.setViewportSize({ width: 844, height: 390 });
    await tap('ابدأ الفوضى');
    await expect(phone.locator('[data-match-phase=playing]')).toBeVisible({ timeout: 30000 });
    await expect(phone.locator('.local-player')).toHaveAttribute('data-team', mine!);
    await expect(phone.locator('.player-label [data-team-mark]')).toHaveCount(4);
    await expect(phone.locator('.score-panel [data-team-score]')).toBeVisible();
    expect(
      await phone
        .locator('.player-label.local-player')
        .evaluate(
          (el) =>
            getComputedStyle(el.querySelector('svg[data-team-mark]')!).fill !==
            getComputedStyle(el).backgroundColor,
        ),
    ).toBe(true);
    await phone.screenshot({ path: info.outputPath('teams-bomb.png') });
    await expect(phone.locator('[data-finished=true]')).toBeVisible({ timeout: 48000 });
    await phone.setViewportSize({ width: 390, height: 844 });
    await expect(phone.locator('[data-finished=true] [data-team-score]').first()).toBeVisible();
    await phone.screenshot({ path: info.outputPath('teams-results.png'), fullPage: true });
    await tap('تعديل الفرق');
    await expect(phone.locator('[data-team-seat]')).toHaveCount(4);
    await expect(phone.locator('.ready-summary')).toContainText('3/4');
    await tap('3v3');
    await expect(phone.locator('[data-team-size="3"]')).toBeVisible();
    await expect(phone.getByRole('button', { name: 'ابدأ الفوضى' })).toBeDisabled();
    await tap('فردي');
    await expect(phone.locator('[data-team-mark]')).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally {
    await phone.close();
  }
});

test('3v3 cup keeps six online seats and the same sides through a reconnect and two legs', async ({
  browser,
}, info) => {
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const origin =
    process.env.CHAOS_E2E_ISOLATED === '1' ? 'http://localhost:4100' : 'http://localhost:4000';
  const tap = (name: string) => phone.getByRole('button', { name, exact: true }).tap();
  const clients: Socket[] = [];
  const views: Snapshot[] = [];
  const send = async (client: Socket, type: string, args = {}) =>
    client.timeout(4500).emitWithAck('command', { id: randomUUID(), type, ...args });
  try {
    await phone.goto('/');
    await tap('افتح أوضة');
    await phone.getByLabel('اسمك في الأوضة').fill('سلمى');
    await tap('يلا نبدأ');
    await expect(phone).toHaveURL(/\/room\/[A-Z2-9]{6}/);
    const code = phone.url().slice(-6);
    await tap('3v3');
    await tap('بطولة من ماتشين');
    await tap('الهروب من الليزر');
    for (let i = 0; i < 5; ++i) {
      // Separate anonymous identities, same public protocol as the other phones.
      const response = await fetch(origin + '/api/session', { method: 'POST' });
      const cookie = response.headers.getSetCookie()[0].split(';')[0];
      const socket = io(origin, {
        transports: ['websocket'],
        extraHeaders: { Cookie: cookie },
        auth: { compact: 1 },
        forceNew: true,
      });
      clients.push(socket);
      socket.on('snapshot', (s) => {
        views[i] = s;
      });
      socket.on('frame', (f) => {
        views[i] = expandFrame(f);
      });
      expect((await send(socket, 'join', { code, skin: 'classic', name: 'Guest ' + i })).ok).toBe(
        true,
      );
    }
    await expect(phone.locator('[data-team-seat]')).toHaveCount(6);
    expect((await send(clients[0], 'shuffleTeams')).error).toBe('HOST_ONLY');
    const seat = phone.locator('[data-side=blue] [data-team-seat]').first();
    const id = await seat.getAttribute('data-team-seat');
    await seat.tap();
    await phone.locator('[data-side=orange] [data-team-seat]').first().tap();
    await expect(phone.locator('[data-side=orange] [data-team-seat="' + id + '"]')).toHaveCount(1);
    for (const client of clients)
      expect((await send(client, 'ready', { ready: true })).ok).toBe(true);
    await tap('أنا جاهز');
    await phone.setViewportSize({ width: 844, height: 390 });
    await tap('ابدأ البطولة');
    const roster = () => views[0].players.map((p) => [p.id, p.team]);
    await expect.poll(() => views[0].phase).toBe('vote');
    const sides = roster();
    clients[1].disconnect();
    await expect.poll(() => views[0].players.filter((p) => !p.connected).length).toBe(1);
    clients[1].connect();
    await expect.poll(() => views[0].players.every((p) => p.connected)).toBe(true);
    expect((await send(clients[0], 'chooseTeam', { team: 'blue' })).error).toBe('TEAMS_PRIVATE');
    const cdp = await phone.context().newCDPSession(phone);
    for (const leg of [1, 2]) {
      await expect(phone.locator('[data-match-phase=playing]')).toBeVisible({ timeout: 28000 });
      await expect(phone.locator('.score-panel .score-row')).toHaveCount(6);
      expect(
        await phone.locator('.score-panel').evaluate((n) => n.scrollHeight - n.clientHeight),
      ).toBeLessThanOrEqual(1);
      if (leg === 1) {
        expect(
          await phone
            .locator('.match-top > div')
            .first()
            .evaluate((n) => n.scrollHeight - n.clientHeight),
        ).toBeLessThanOrEqual(1);
        await phone.screenshot({ path: info.outputPath('teams-six.png') });
      }
      for (const state of views) expect(state.players.map((p) => [p.id, p.team])).toEqual(sides);
      const board = phone.locator('[data-cup]');
      await expect(board).toHaveAttribute('data-completed', String(leg), { timeout: 43000 });
      await expect.poll(() => views.every((s) => s.tournament?.completed === leg)).toBe(true);
      const totals = teamTotals(views[0].tournament!.standings);
      for (const side of ['blue', 'orange'] as const)
        await expect(board.locator('[data-team=' + side + '] strong')).toHaveText(
          String(totals[side]),
        );
      if (leg === 1) {
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        await tap('الماتش اللي بعده');
      }
    }
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await cdp.detach();
    await phone.setViewportSize({ width: 320, height: 740 });
    await expect(phone.locator('[data-cup-xp]')).toBeVisible();
    expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await phone.screenshot({ path: info.outputPath('teams-cup.png') });
    await tap('ارجع للأوضة');
    await expect(phone.locator('[data-team-size="3"]')).toBeVisible();
    expect(roster()).toEqual(sides);
  } finally {
    clients.forEach((s) => s.disconnect());
    await phone.close();
  }
});
