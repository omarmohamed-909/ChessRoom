import { test, expect } from '@playwright/test';
test('a new guest sees the leaderboard and locked rewards', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Switch language' })).toBeVisible();
  await page.getByRole('button', { name: 'Switch language' }).click();
  await expect(page.getByRole('button', { name: 'Server connected' })).toBeVisible();
  await page.getByRole('button', { name: 'Your stats' }).first().click();
  await expect(page.getByRole('heading', { name: 'Server leaderboard' })).toBeVisible();
  await expect(page.getByText('Clean sweep', { exact: true })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page
    .getByRole('button', { name: /Your character/ })
    .first()
    .click();
  await page.getByRole('button', { name: /Eclipse locked/ }).click();
  await expect(page.getByRole('button', { name: 'Locked', exact: true })).toBeDisabled();
  await expect(page.getByText(/Finish alone in first/)).toBeVisible();
  await expect(page.getByRole('dialog').locator('button[data-locked="false"]')).toHaveCount(8);
  for (const name of ['Bolt', 'Prickle', 'Roary', 'DJ Sting', 'Batzo', 'Boing', 'Orbit', 'Ember']) {
    const character = page.getByRole('dialog').getByRole('button', { name: new RegExp(name) });
    await character.click();
    await expect(character).toHaveAttribute('aria-pressed', 'true');
  }
});
test('room entry keeps the nickname and pasted code while changing character', async ({page, browser}) => {
  const host = await browser.newPage();
  try {
    await host.goto('/');
    await host.getByRole('button', { name: 'افتح أوضة', exact: true }).click();
    await host.getByLabel('اسمك في الأوضة').fill('عمر');
    await host.getByRole('button', { name: 'يلا نبدأ' }).click();
    await expect(host).toHaveURL(/\/room\/[A-Z2-9]{6}/);
    const code = host.url().slice(-6);
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/');
    const dialog = page.getByRole('dialog');
    const quick = page.getByRole('button', {name:'ماتش سريع',exact:true});
    await quick.click();
    await dialog.getByLabel('اسمك في الأوضة').fill('نور');
    await page.keyboard.press('Escape');
    await quick.click();
    await expect(dialog.getByLabel('اسمك في الأوضة')).toHaveValue('نور');
    await page.keyboard.press('Escape');
    await page.getByRole('button', {name:'ادخل بكود',exact:true}).click();
    const field = dialog.getByLabel('كود الأوضة');
    await field.fill('abc٢٣٤');
    await expect(field).toHaveValue('ABC234');
    await field.evaluate((el, code) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', code.slice(0,3) + ' - ' + code.slice(3));
      el.dispatchEvent(new ClipboardEvent('paste', {clipboardData, bubbles:true, cancelable:true}));
    }, code.toLowerCase());
    await dialog.getByRole('button', {name:'شخصيتك'}).click();
    await dialog.getByRole('button', {name:'زنبرك'}).click();
    await dialog.getByRole('button', {name:'حفظ',exact:true}).click();
    await expect(field).toHaveValue(code);
    await field.fill('');
    await field.evaluate((el, link) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', link);
      el.dispatchEvent(new ClipboardEvent('paste', {clipboardData, bubbles:true, cancelable:true}));
    }, host.url() + '?from=mobile');
    await expect(field).toHaveValue(code);
    await expect(dialog.getByLabel('اسمك في الأوضة')).toHaveValue('نور');
    await dialog.getByRole('button', {name:'ادخل الأوضة'}).click();
    await expect(page).toHaveURL(host.url());
    await expect(host.locator('.crew-slot.occupied')).toHaveCount(2);
  } finally {
    await host.close();
  }
});
test('public match connects lobby chat, safe zone, and achievement rewards', async ({
  browser,
}) => {
  const first = await browser.newPage();
  const second = await browser.newPage();
  try {
    for (const [page, name] of [
      [first, 'شرارة'],
      [second, 'برق'],
    ] as const) {
      await page.goto('/');
      await page.getByRole('button', { name: 'ماتش سريع', exact: true }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('اسمك في الأوضة').fill(name);
      await dialog.getByRole('button', { name: 'ماتش سريع', exact: true }).click();
      await expect(page).toHaveURL(/\/room\/[A-Z2-9]{6}/);
      await expect(page.locator('.section-kicker').filter({ hasText: 'أوضة عامة' })).toBeVisible();
    }
    expect(second.url()).toBe(first.url());
    await expect(first.locator('.crew-slot.occupied')).toHaveCount(2);
    await first.getByRole('button', { name: 'دقيقة واحدة', exact: true }).click();
    await expect(second.getByRole('log')).toContainText('دقيقة واحدة');
    await second.getByRole('button', { name: '👋', exact: true }).click();
    await expect(first.getByRole('log')).toContainText('👋');
    await expect
      .poll(() => first.evaluate(() => Boolean(navigator.serviceWorker.controller)))
      .toBe(true);
    for (const length of [3, 2, 1]) {
      await first.getByRole('button', { name: 'احذف الجولة 1', exact: true }).click();
      await expect(first.locator('.playlist-count')).toContainText(`${length}/`);
    }
    await first.getByRole('button', { name: 'أنا جاهز', exact: true }).click();
    await second.getByRole('button', { name: 'أنا جاهز', exact: true }).click();
    await first.getByRole('button', { name: 'ابدأ الفوضى', exact: true }).click();
    await expect(first.getByRole('heading', { name: 'المنطقة الآمنة', exact: true })).toBeVisible();
    await expect(first.getByRole('log')).toHaveCount(0);
    await expect(first.locator('.round-overlay [data-next="final"]')).toContainText(
      'الترتيب النهائي', { timeout: 55000 },
    );
    await expect(first.locator('.save-status')).toContainText(/محفوظة|اتحفظت/, { timeout: 55000 });
    await expect(first.locator('.match-moment')).toContainText('جولة واحدة');
    const request = second.getByRole('button', { name: 'اطلب إعادة' });
    await request.click();
    const response = first.getByRole('status').filter({ hasText: 'برق' });
    await expect(response).toBeVisible();
    await second.getByRole('button', { name: 'الغِ الطلب' }).click();
    await expect(response).toHaveCount(0);
    await expect(request).toHaveAttribute('aria-pressed', 'false');
    const champion = first.locator('b').filter({ hasText: /^#1$/ }).first();
    const winnerName = (await champion.locator('..').locator('strong').innerText()).trim();
    const winner = winnerName === 'شرارة' ? first : second;
    await winner.getByRole('button', { name: 'إحصائياتك', exact: true }).first().click();
    const stats = winner.getByRole('dialog');
    await expect(stats.getByRole('heading', { name: 'متصدرو السيرفر' })).toBeVisible();
    const code = new URL(winner.url()).pathname.split('/').at(-1)!;
    await expect(stats.getByText(code, { exact: true })).toBeVisible();
    await expect(stats.getByRole('article').filter({ hasText: 'أول فوز' })).toContainText('اتفتح');
    await winner.keyboard.press('Escape');
    await winner.getByRole('button', { name: 'اخرج', exact: true }).click();
    const remaining = winner === first ? second : first;
    await expect(remaining.getByRole('button', { name: 'انسخ الدعوة' })).toBeVisible();
    await expect(remaining.locator('.results-page [data-first]')).toHaveCount(2);
    await expect(remaining.locator('.results-page [data-first=true]').first()).toContainText(winnerName);
  } finally {
    await Promise.all([first.close(), second.close()]);
  }
});
test('PWA manifest has install icons and the service worker handles an offline launch', async ({
  page,
  request,
  context,
}) => {
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ id: '/', start_url: '/', scope: '/', display: 'standalone' });
  for (const icon of manifest.icons) {
    const response = await request.get(icon.src);
    expect(response.ok()).toBe(true);
    const png = await response.body();
    const [width, height] = icon.sizes.split('x').map(Number);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([width, height]);
  }
  expect(manifest.icons).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ sizes: '192x192' }),
      expect.objectContaining({ sizes: '512x512', purpose: 'maskable' }),
    ]),
  );
  await page.goto('/');
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);
  // Disconnect the worker's upstream fetch too. A cached home response can
  // otherwise satisfy reload before Chromium applies offline emulation.
  const home = page.url();
  await context.route(home, (route) =>
    route.request().serviceWorker() ? route.abort('internetdisconnected') : route.continue(),
  );
  await context.setOffline(true);
  const offline = await page.reload();
  expect(offline?.fromServiceWorker()).toBe(true);
  expect(offline?.status()).toBe(503);
  await expect(page.getByRole('heading', { name: 'الاتصال مقطوع' })).toBeVisible();
  await context.unroute(home);
  await context.setOffline(false);
  await page.getByRole('button', { name: /Retry/ }).click();
  await expect(page.getByRole('button', { name: 'ماتش سريع', exact: true })).toBeVisible();
});
test('each game card starts its own practice and the logo offers a safe way home', async ({ page }) => {
  await page.goto('/');
  const logo = page.getByRole('link', { name: 'CHAOS ROOM', exact: true });
  const cards = page.getByRole('button', { name: /^جرّب لوحدك —/ });
  const modes = ['tiles', 'batteries', 'doors', 'zone', 'push', 'bomb', 'laser', 'racing', 'coins', 'ice', 'meteors'];
  await expect(cards).toHaveCount(modes.length);
  for (const [i, game] of modes.entries()) {
    await cards.nth(i).click();
    await expect(page.locator('main.match-page')).toHaveAttribute('data-arena', game);
    await expect(page.locator('.match-top .section-kicker')).toContainText('01 / 01');
    const room = page.url();
    await logo.click();
    await page.getByRole('button', { name: 'خليك في الأوضة' }).click();
    await expect(page).toHaveURL(room);
    await expect(page.locator('main.match-page')).toHaveAttribute('data-arena', game);
    if (game === 'tiles') {
      await expect(page.locator('.results-breakdown > div')).toHaveCount(1, { timeout: 75000 });
    }
    await logo.click();
    await page.getByRole('button', { name: 'اخرج للرئيسية' }).click();
    await expect(page).toHaveURL('/');
    await expect(cards).toHaveCount(modes.length);
  }
  await page.getByRole('button', { name: 'إزاي تلعب؟', exact: true }).click();
  const guide = page.getByRole('dialog');
  await expect(guide.getByRole('heading', { name: /إزاي تلعب/ })).toBeVisible();
  await guide.getByRole('button', { name: 'خطف البطاريات' }).click();
  await expect(guide.getByRole('heading', { name: 'خطف البطاريات' })).toBeVisible();
  await expect(guide).toContainText('بطاريات مضاعفة في النص');
  await guide.getByText('بلّغ عن مشكلة', { exact: true }).click();
  await expect(guide.getByRole('textbox')).toBeVisible();
});

test('the lobby logo keeps the room on cancel and returns home on confirmation', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Switch language' }).click();
  await page.getByRole('button', { name: 'Create a room', exact: true }).click();
  await page.getByLabel('Your nickname').fill('Mira');
  await page.getByRole('button', { name: 'Let’s go' }).click();
  await expect(page).toHaveURL(/\/room\/[A-Z2-9]{6}/);
  const room = page.url();
  const logo = page.getByRole('link', { name: 'CHAOS ROOM', exact: true });
  await logo.click();
  await page.getByRole('button', { name: 'Stay in room' }).click();
  await expect(page).toHaveURL(room);
  await expect(page.locator('.crew-slot.occupied')).toHaveCount(1);
  await logo.click();
  await page.getByRole('button', { name: 'Leave room', exact: true }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { name: /Chaos is better/ })).toBeVisible();
});

test('solo opening teaches a real dash landing after the vote', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto('/');
  await page.locator('.training-link').click();
  await expect(page.locator('.local-player')).toHaveText('إنت');
  await expect(page.locator('.match-top .section-kicker')).toContainText('01 / 04');
  const view = page.locator('canvas[data-arena="skyfall"]');
  // Observe the brief reveal in the page even if the browser is busy rendering the first frame.
  const [original] = await Promise.all([
    view.elementHandle(),
    expect(view).toHaveAttribute('data-phase', 'vote'),
    page.waitForFunction(() => document.querySelector('.reveal-overlay')?.getClientRects().length),
  ]);
  await expect(page.locator('.arena-message')).toContainText('ناحية اليمين');
  await page.keyboard.press('Space');
  await expect(page.locator('.action-feedback')).toHaveText('عدّيت الفجوة!');
  await expect(view).toHaveAttribute('data-phase', 'playing');
  expect(await original?.evaluate((el) => el.isConnected)).toBe(true);
  expect(requests.some((url) => /phaser/i.test(url))).toBe(false);
  await page.locator('.arena-panel').screenshot({ path: 'test-results/tile-arena.png' });
});
test('a WebGL failure leaves a playable Canvas board', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = new Proxy(get, {
      apply(target, canvas, args) {
        return String(args[0]).includes('webgl') ? null : Reflect.apply(target, canvas, args);
      },
    });
  });
  await page.goto('/');
  await page.locator('.training-link').click();
  await expect(page.locator('.phaser-mount canvas')).toBeVisible();
  await page.keyboard.down('ArrowLeft');
  await expect(page.locator('.vote-labels > [data-selected="true"]')).toContainText('A');
  await page.keyboard.up('ArrowLeft');
});
test('two guests finish all four games, save results and rematch', async ({ browser }) => {
  test.setTimeout(330000);
  const a = await browser.newContext(),
    b = await browser.newContext({
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      isMobile: true,
    }),
    host = await a.newPage(),
    guest = await b.newPage();
  const errors: string[] = [];
  host.on('pageerror', (e) => errors.push(e.message));
  guest.on('pageerror', (e) => errors.push(e.message));
  // Exercise input while the first arena is loading. Two simultaneous shader
  // compilations on software WebGL can queue CDP touches past the vote window.
  let releaseArena!: () => void;
  const arenaReady = new Promise<void>((resolve) => { releaseArena = resolve; });
  for (const page of [host, guest]) {
    await page.route('**/models/skyfall.glb.gz', async (route) => {
      await arenaReady;
      await route.continue();
    }, { times: 1 });
  }
  await host.goto('/');
  await host.getByRole('button', { name: 'Switch language' }).click();
  await expect(host.getByRole('button', { name: 'Server connected' })).toBeVisible();
  await host.getByRole('button', { name: 'Create a room', exact: true }).click();
  await host.getByLabel('Your nickname').fill('Omar');
  await host.getByRole('dialog').getByRole('button', { name: 'Your character' }).click();
  await host.getByRole('button', { name: /Roary/ }).click();
  await host.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(host.getByLabel('Your nickname')).toHaveValue('Omar');
  await host.getByRole('button', { name: 'Let’s go' }).click();
  await expect(host).toHaveURL(/\/room\/[A-Z2-9]{6}/);
  const url = host.url();
  await guest.goto(url);
  await guest.getByLabel('اسمك في الأوضة').fill('نور');
  await guest.getByRole('button', { name: 'ادخل الأوضة', exact: true }).click();
  await expect(host.locator('.crew-slot.occupied')).toHaveCount(2);
  await expect(host.locator('.ready-summary')).toContainText('0/2');
  await host.getByRole('button', { name: 'I’m ready', exact: true }).click();
  await guest.getByRole('button', { name: 'أنا جاهز', exact: true }).click();
  await expect(host.locator('.ready-summary')).toContainText('2/2');
  const touch = await b.newCDPSession(guest);
  await Promise.all([
    host.getByRole('button', { name: 'Start the chaos' }).click(),
    (async () => {
      await Promise.all([
        expect(host.locator('.vote-readout')).toContainText('Abstaining'),
        expect(host.locator('.board-wrap[data-input-ready=true]')).toBeVisible(),
      ]);
      // Assert the side and its count in one DOM observation while the player is on the pad.
      const pad = host.locator('.vote-labels > [data-selected="true"]').filter({ hasText: 'A' });
      await host.keyboard.down('ArrowLeft');
      try {
        await expect(pad.locator('.vote-count')).toHaveText('1', { timeout: 7000 });
      } finally {
        await host.keyboard.up('ArrowLeft');
      }
      await host.keyboard.press('Space');
      await expect(host.locator('.dash-status')).toContainText('s');
    })(),
    (async () => {
      const controls = await guest.waitForFunction(
        () => {
          const point = (selector: string, fraction: number) => {
            const rect = document.querySelector(selector)?.getBoundingClientRect();
            if (!rect) return null;
            const x = rect.left + rect.width * fraction;
            const y = rect.top + rect.height / 2;
            return document.elementFromPoint(x, y)?.closest(selector) ? { x, y } : null;
          };
          if (!document.querySelector('.board-wrap[data-input-ready=true] .touch-dash:enabled')) return null;
          const stick = point('.joystick', 0.8);
          const dash = point('.touch-dash', 0.5);
          if (!stick || !dash) return null;
          return { stick, dash };
        },
        undefined,
        { polling: 50, timeout: 15000 },
      );
      const points = await controls.jsonValue();
      if (!points) throw new Error('Touch controls did not settle inside the viewport');
      const { stick, dash } = points;
      // Chromium dispatches one pointerdown per point. Start observing both short-lived
      // UI states before waiting for the compositor to acknowledge the input.
      try {
        await Promise.all([
          expect(guest.locator('.touch-dash[data-confirmed=true] small')).toHaveText(/^[1-4]s$/),
          expect(guest.locator('.vote-labels > [data-selected="true"]')).toContainText('B'),
          touch.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [{ id: 1, ...stick }, { id: 2, ...dash }],
          }),
        ]);
      } finally {
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
    })(),
  ]).finally(releaseArena);
  await Promise.all(
    [host, guest].map((page) => expect(page.locator('canvas[data-arena=skyfall]')).toBeVisible()),
  );
  await expect(host.getByRole('heading', { name: 'Battery bandits', exact: true })).toBeVisible({
    timeout: 65000,
  });
  await expect(guest.getByRole('heading', { name: 'خطف البطاريات', exact: true })).toBeVisible();
  await expect(guest.locator('.deposit-label').first()).toBeVisible();
  await guest.locator('.arena-panel').screenshot({ path: 'test-results/battery-arena.png' });
  await expect(guest.locator('.arena-message')).toContainText('معاك');
  await expect(host.getByRole('heading', { name: 'Fake door', exact: true })).toBeVisible({
    timeout: 70000,
  });
  await expect(host.locator('.clue-label')).toContainText('1 / 3');
  await host.locator('.arena-panel').screenshot({ path: 'test-results/door-arena.png' });
  await expect(host.getByRole('heading', { name: 'Shrinking safe zone', exact: true })).toBeVisible(
    {
      timeout: 70000,
    },
  );
  await expect(host.getByRole('heading', { name: 'Champions of chaos', exact: false })).toBeVisible(
    { timeout: 70000 },
  );
  await expect(guest.getByRole('heading', { name: 'أبطال الفوضى', exact: false })).toBeVisible();
  await expect(host.locator('.results-breakdown>div')).toHaveCount(4);
  await expect(host.locator('.save-status')).toContainText(/Saved|saved/);
  await expect(guest.getByRole('status').filter({hasText: 'المضيف'})).toBeVisible();
  await host.screenshot({ path: 'test-results/match-results.png', fullPage: true });
  const download = host.waitForEvent('download');
  await host.getByRole('button', { name: 'Download result card' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.svg$/);
  await host.getByRole('button', { name: 'Play again', exact: true }).click();
  await expect(host.getByRole('heading', { name: 'Floor is falling', exact: true })).toBeVisible();
  await host.getByRole('button', { name: 'Leave', exact: true }).click();
  await expect(host.getByRole('heading', { name: /Chaos is better/ })).toBeVisible();
  expect(errors).toEqual([]);
  await a.close();
  await b.close();
});
test('phone browser bars and rotation keep both controls outside the arena', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 760, height: 220 },
    hasTouch: true,
    isMobile: true,
  });
  await page.goto('/');
  await page.locator('.status-online').first().waitFor();
  await page.locator('.training-link').click();
  await page.waitForSelector('.board-wrap[data-input-ready=true]');
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await page.getByRole('button', {name: 'الخروج من ملء الشاشة'}).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  await page.locator('.board-wrap[data-world]').waitFor();
  for (const [width, height] of [[760, 220], [844, 390], [568, 320], [915, 412], [667, 375], [320, 568], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => page.evaluate(() => {
      const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      const board = rect('.board-wrap');
      const stick = rect('.joystick');
      const grip = rect('.steer-area');
      const dash = rect('.touch-dash');
      const visible = [board, stick, dash].every(r =>
        r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight);
      const clear = innerWidth > innerHeight
        ? stick.right <= board.left && dash.left >= board.right
        : stick.top >= board.bottom && dash.top >= board.bottom;
      if (innerWidth > innerHeight) {
        const time = rect('.match-top > :nth-child(2)');
        const buttons = rect('.match-top > :last-child');
        const scores = rect('.score-panel');
        const hint = rect('.arena-message');
        const fieldFits = board.height >= innerHeight - 10 &&
          board.width >= Math.min(innerWidth * 0.68, (innerHeight - 10) * 1.9);
        const sidesClear = stick.right + 7 <= board.left && dash.left >= board.right + 7 &&
          time.right <= board.left && buttons.left >= board.right &&
          scores.top >= buttons.bottom && scores.bottom <= dash.top && hint.bottom <= stick.top;
        if (!fieldFits || !sidesClear || grip.right > board.left + 0.5 ||
            grip.top < hint.bottom || grip.height < stick.height + 10) return false;
      }
      // Both the visible pad and a comfortable starting point to its right accept touch.
      const reach = innerWidth > innerHeight ? board.left + 34 : grip.right - 6;
      const target = document.elementFromPoint(reach, stick.top + stick.height / 2);
      return visible && clear && Math.abs(stick.width - stick.height) < 1 &&
        !!target?.closest('.steer-area') && document.documentElement.scrollWidth <= innerWidth;
    })).toBe(true);
  }
  await page.close();
});

test('landscape HUD keeps six names readable outside the full-size arena', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true,
  });
  try {
    await page.addInitScript(() => Object.defineProperty(document, 'fullscreenEnabled', { value: false }));
    await page.goto('/');
    await page.locator('.status-online').first().waitFor();
    const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
    const nickname = 'صقر الصحراء السريع';
    await click('افتح أوضة');
    await page.getByLabel('اسمك في الأوضة').fill(nickname);
    await click('يلا نبدأ');
    for (let count = 2; count <= 6; count++) {
      await click('ضيف بوت');
      await expect(page.locator('.crew-slot.occupied')).toHaveCount(count);
    }
    await click('أنا جاهز');
    await click('ابدأ الفوضى');
    await page.locator('.board-wrap[data-world]').waitFor();
    await expect(page.locator('.score-row[data-me=true] bdi')).toHaveText(nickname);
    await expect(page.locator('.score-row bdi')).toHaveCount(6);
    for (const [width, height, fieldWidth] of [[844,390,625], [568,320,388], [760,220,411]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(() => page.evaluate((minWidth) => {
        const rect = (s: string) => document.querySelector(s)!.getBoundingClientRect();
        const field = rect('.board-wrap');
        const list = rect('.score-panel');
        const timer = rect('[role=timer]');
        const names = Array.from(document.querySelectorAll('.score-row bdi'));
        return names.every(el => el.clientWidth > 0 && el.scrollWidth <= el.clientWidth + 1)
          && field.width >= minWidth && field.height >= innerHeight - 10
          && timer.right <= field.left && timer.bottom <= rect('.match-top > :first-child').top
          && list.left >= field.right && list.bottom < rect('.touch-dash').top;
      }, fieldWidth)).toBe(true);
      await page.screenshot({ path: `test-results/hud-${width}.png` });
    }
  } finally {
    await page.close();
  }
});

test('touch steering follows a second finger dash and resets on cancel', async ({browser}) => {
  const page = await browser.newPage({
    viewport: {width: 844, height: 390}, hasTouch: true, isMobile: true,
  });
  try {
    await page.goto('/');
    await page.locator('.status-online').first().waitFor();
    await page.getByRole('button', {name: /^جرّب لوحدك —/}).nth(1).click();
    await page.locator('main[data-match-phase=playing] .board-wrap[data-input-ready=true]').waitFor({timeout: 30000});
    await expect(page.locator('.board-wrap[data-world] canvas[data-arena]')).toBeVisible();
    const stick = page.locator('.joystick');
    const dash = page.locator('.touch-dash');
    const area = await page.locator('.board-wrap').boundingBox();
    const pad = (await stick.boundingBox())!;
    const button = (await dash.boundingBox())!;
    const touch = await page.context().newCDPSession(page);
    // Land outside the visible circle, drag into the arena, then reverse
    // without retracing the swipe or lifting the thumb.
    const start = { id: 1, x: pad.x + pad.width / 2, y: pad.y - 10 };
    const drag = (dx: number) => touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ ...start, x: start.x + dx }],
    });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    await expect(stick).toHaveAttribute('data-held', 'true');
    const offset = () => stick.evaluate((el) => {
      const base = el.getBoundingClientRect();
      const knob = el.querySelector('span')!.getBoundingClientRect();
      return knob.x + knob.width / 2 - (base.x + base.width / 2);
    });
    expect(Math.abs(await offset())).toBeLessThan(1);
    await drag(105);
    await expect.poll(offset).toBeGreaterThan(15);
    await drag(65);
    await expect.poll(offset).toBeLessThan(-15);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(stick).not.toHaveAttribute('data-held','true');
    await expect.poll(async () => Math.abs(await offset())).toBeLessThan(1);
    // Begin well inside the transparent extension. Keep the base outside the
    // board while the thumb crosses both edges of the visible circle.
    const wideStart = { id: 1, x: area!.x + 80, y: pad.y + pad.height / 2 };
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [wideStart] });
    await expect(stick).toHaveAttribute('data-held', 'true');
    expect(Math.abs(await offset())).toBeLessThan(1);
    const shifted = (await stick.boundingBox())!;
    expect(shifted.x).toBeGreaterThan(pad.x + 5);
    expect(shifted.x + shifted.width).toBeLessThanOrEqual(area!.x + 0.5);
    const slide = (x: number) => touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ ...wideStart, x }],
    });
    await slide(18);
    await expect.poll(offset).toBeLessThan(-15);
    expect((await stick.boundingBox())!.x).toBeLessThan(pad.x - 5);
    await slide(60);
    await expect.poll(offset).toBeGreaterThan(15);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(() => stick.boundingBox()).toEqual(pad);
    const right = { id: 1, x: pad.x + pad.width * 0.8, y: pad.y + pad.height / 2 };
    const press = { id: 2, x: button.x + button.width / 2, y: button.y + button.height / 2 };
    await touch.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[right,press]});
    await expect(dash).toHaveAttribute('data-charging', 'true');
    await touch.send('Input.dispatchTouchEvent', {
      type:'touchMove', touchPoints:[{...right,x:pad.x + pad.width/2,y:pad.y},press],
    });
    await expect.poll(async () => (await stick.locator('span').boundingBox())!.y).toBeLessThan(pad.y + pad.height * 0.15);
    await touch.send('Input.dispatchTouchEvent', {type:'touchCancel',touchPoints:[]});
    await expect(stick).not.toHaveAttribute('data-held','true');
    await expect(dash).toBeEnabled();
    await expect(dash.locator('circle')).toHaveAttribute('stroke-dashoffset','0');
    expect(await page.locator('.board-wrap').boundingBox()).toEqual(area);
  } finally {
    await page.close();
  }
});

test('phone can retry a rejected fullscreen request without interrupting play', async ({ browser }) => {
  const page = await browser.newPage({ viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true });
  await page.addInitScript(() => {
    const request = Element.prototype.requestFullscreen;
    Element.prototype.requestFullscreen = function () {
      Element.prototype.requestFullscreen = request;
      return Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
    };
  });
  await page.goto('/');
  await page.locator('.status-online').first().waitFor();
  await page.locator('.training-link').click();
  await expect(page.locator('.board-wrap[data-input-ready=true]')).toBeVisible();
  await page.getByRole('button', { name: 'ملء الشاشة بالعرض' }).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await page.locator('.match-top button').last().click();
  await expect(page.locator('.training-link')).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  await page.close();
});

test('landing keeps play and wardrobe in reach across viewport sizes', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.status-online')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const play = page.getByRole('button', { name: 'ماتش سريع', exact: true });
  for (const [width, height] of [[1487, 1058], [844, 390], [568, 320], [390, 844], [320, 568]]) {
    await page.setViewportSize({ width, height });
    await expect(play).toBeInViewport();
    await expect(page.getByRole('button', { name: 'شخصيتك', exact: true })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ path: `test-results/landing-${width}.png` });
  }
  await play.click();
  await expect(page.getByRole('dialog').getByLabel('اسمك في الأوضة')).toBeVisible();
  expect(errors).toEqual([]);
});

test('landing keeps its 3D poster and accepts early practice while connecting', async ({ page }) => {
  let resume!: () => void;
  const ready = new Promise<void>((resolve) => { resume = resolve; });
  await page.route('**/api/session', async (route) => {
    await ready;
    await route.continue();
  });
  await page.route('**/models/home.glb.gz', (route) => route.abort());
  await page.goto('/');
  const artwork = page.locator('[data-sky-run] img');
  await expect(artwork).toHaveJSProperty('naturalWidth', 1487);
  await page.locator('main section').last().scrollIntoViewIfNeeded();
  const poster = page.locator('[data-stage="home"] img');
  await expect(poster).toHaveJSProperty('naturalWidth', 1120);
  await expect(poster.locator('..')).toHaveCSS('opacity', '1');
  await expect(page.locator('.training-link')).toHaveText('جرّب لوحدك');
  await expect(page.getByText(/بنوصل بالسيرفر|الاتصال اتقطع/)).toHaveCount(0);
  const cards = page.getByRole('button', { name: /^جرّب لوحدك —/ });
  await expect(cards.first()).toHaveCSS('opacity', '1');
  await cards.nth(1).click();
  await expect(page.getByRole('status')).toContainText('بنوصل بالسيرفر');
  resume();
  await expect(page.locator('main.match-page')).toHaveAttribute('data-arena', 'batteries');
  await expect(page.locator('.match-top .section-kicker')).toContainText('01 / 01');
});

test('a persistent session failure offers one retry and clears on recovery', async ({ page }) => {
  await page.route('**/api/session', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('.status-offline')).toBeAttached();
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('الاتصال اتقطع');
  await expect(page.locator('.training-link')).toBeDisabled();
  await expect(page.locator('.training-link')).toHaveText('جرّب لوحدك');
  await page.unroute('**/api/session');
  await page.getByRole('button', { name: 'حاول تاني' }).click();
  await expect(page.locator('.status-online')).toBeVisible();
  await expect(page.getByRole('status')).toHaveCount(0);
  await expect(page.locator('.training-link')).toBeEnabled();
});

test('mobile landing, language, cosmetics and settings', async ({ browser }) => {
  const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    }),
    page = await context.newPage();
  // Exercise the animated landing independently of the CI runner's CPU quota.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8 });
    Object.defineProperty(navigator, 'deviceMemory', { value: 8 });
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /الفوضى أحلى/ })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('[data-sky-run] canvas')).toBeVisible();
  await expect(page.getByText('غيّر مظهرك')).toHaveCount(0);
  await page.locator('.mobile-wardrobe').click();
  await expect(page.locator('dialog [data-stage="wardrobe"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('main section').last().scrollIntoViewIfNeeded();
  const posterLayer = page.locator('[data-stage="home"] img').locator('..');
  await expect(posterLayer).toHaveCSS('transition-duration', '0.25s');
  await expect(page.locator('[data-stage="home"] [data-rendered] canvas')).toBeVisible();
  await expect(posterLayer).toHaveCSS('opacity', '0');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('[data-sky-run] canvas')).toHaveCount(0);
  await expect(posterLayer).toHaveCSS('transition-duration', '0s');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: 'test-results/mobile-home.png',
    fullPage: true,
    animations: 'disabled',
  });
  await page.getByRole('button', { name: 'الإعدادات', exact: true }).click();
  await page.getByRole('switch', { name: 'تقليل الحركة' }).check();
  await expect(page.locator('[data-sky-run] canvas')).toHaveCount(0);
  await expect(posterLayer).toHaveCSS('transition-duration', '0s');
  await page.getByRole('button', { name: 'إغلاق', exact: true }).click();
  await page.getByRole('button', { name: 'Switch language' }).click();
  await expect(page.getByRole('heading', { name: /Chaos is better/ })).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('button', { name: 'Account', exact: true }).click();
  await expect(page.getByText(/Account linking is unavailable/)).toBeVisible();
  const profile = page.getByRole('dialog');
  await expect(profile.locator('dd')).toHaveText(['0', '0', '0']);
  await profile.getByRole('button', { name: 'Your character' }).click();
  await profile.getByRole('button', { name: 'Boing' }).click();
  await profile.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(profile.getByRole('heading', { name: /Account/ })).toBeVisible();
  await expect(profile.getByText('Boing', { exact: true })).toBeVisible();
  await profile.getByRole('button', { name: 'Your stats' }).click();
  await expect(profile.getByRole('heading', { name: /Server leaderboard/ })).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole('button', { name: 'Switch language' }).click();
  await expect(page.getByRole('heading', { name: /الفوضى أحلى/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);
  await page.screenshot({ path: 'test-results/desktop-home.png', fullPage: true });
  await context.close();
});
test('branding assets, room preview metadata, privacy and terms pages', async ({
  page,
  request,
}) => {
  for (const [path, type] of [
    ['/icon.svg', 'image/svg+xml'],
    ['/manifest.webmanifest', 'application/manifest+json'],
    ['/apple-icon', 'image/png'],
    ['/opengraph-image', 'image/png'],
    ['/room/DQQ224/opengraph-image', 'image/png'],
  ] as const) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
    expect(res.headers()['content-type'], path).toContain(type);
  }
  const inviteHtml = await (await request.get('/room/DQQ224')).text();
  expect(inviteHtml).toContain('DQQ224');
  await page.goto('/');
  await page.getByRole('link', { name: 'الخصوصية' }).click();
  await expect(page.getByRole('heading', { name: /سياسة الخصوصية/ })).toBeVisible();
  await page.getByRole('button', { name: 'Switch language' }).click();
  await expect(page.getByRole('heading', { name: /Privacy Policy/ })).toBeVisible();
  await page.getByRole('link', { name: 'Terms of Use' }).click();
  await expect(page.getByRole('heading', { name: /Terms of Use/ })).toBeVisible();
  const licenses = page.locator('a[href="#licenses"]');
  await licenses.click();
  await expect(page.locator('#licenses')).toBeInViewport();
  await expect(licenses).toHaveAttribute('aria-current', 'location');
  await page.getByRole('link', { name: 'Back to top' }).click();
  await page.getByRole('link', { name: 'Back to game' }).click();
  await expect(page.getByRole('heading', { name: /Chaos is better/ })).toBeVisible();
  await page.getByRole('button', { name: 'Your stats' }).click();
  await expect(page.getByRole('heading', { name: /Your stats/ })).toBeVisible();
  await expect(page.getByText(/No matches recorded yet/)).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: 'Create a room', exact: true }).click();
  await page.getByLabel('Your nickname').fill('SoloHost');
  await page.getByRole('button', { name: 'Let’s go' }).click();
  await expect(page).toHaveURL(/\/room\/[A-Z2-9]{6}/);
  await expect(page.getByRole('button', { name: 'Add bot' }).first()).toBeVisible();
  const levels = page.getByRole('group', { name: 'New bot difficulty' });
  await expect(page.getByRole('button', { name: 'Add bot', exact: true })).toHaveCount(1);
  await expect(page.locator('main aside img')).toHaveCount(4);
  await expect(levels.getByRole('button', { name: 'Easy' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Add bot' }).first().click();
  await expect(page.locator('.crew-slot.occupied')).toHaveCount(2);
  await expect(page.locator('.bot-badge')).toHaveText('BOT');
  const botLevel = page.getByRole('combobox', { name: 'Bot difficulty SparkBot' });
  await expect(botLevel).toHaveValue('easy');
  await botLevel.selectOption('hard');
  await expect(botLevel).toHaveValue('hard');
  await levels.getByRole('button', { name: 'Medium' }).click();
  await page.getByRole('button', { name: 'Add bot' }).first().click();
  await expect(page.getByRole('combobox', { name: 'Bot difficulty SproutBot' })).toHaveValue('medium');
  await expect(botLevel).toHaveValue('hard');
  await page.getByRole('button', { name: 'Marathon (5)' }).click();
  await expect(page.locator('.playlist-count')).toHaveText('5/6');
  await page.getByRole('button', { name: /Switch round game 1/ }).click();
  await page.getByRole('button', { name: 'I’m ready', exact: true }).click();
  await page.getByRole('button', { name: 'Start the chaos' }).click();
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Battery bandits', exact: true })).toBeVisible();
  await expect(page.locator('.match-top .section-kicker')).toContainText('01 / 05');
});
