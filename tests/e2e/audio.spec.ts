import { expect, test } from '@playwright/test';

test('home music produces a signal, stops on mute and respects the saved choice', async ({ page }) => {
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = new Proxy(connect, {
      apply(target, source, args) {
        const result = Reflect.apply(target, source, args);
        if (args[0] instanceof AudioDestinationNode) {
          const meter = source.context.createAnalyser();
          Reflect.apply(target, source, [meter]);
          Object.assign(window, { outputMeter: meter });
        }
        return result;
      },
    });
  });
  const peak = () => page.evaluate(() => {
    const meter = (window as Window & { outputMeter?: AnalyserNode }).outputMeter;
    if (!meter || meter.context.state !== 'running') return -1;
    const samples = new Float32Array(meter.fftSize);
    meter.getFloatTimeDomainData(samples);
    return Math.max(...samples.map(Math.abs));
  });
  await page.goto('/');
  const music = page.locator('[data-music-toggle]');
  await expect(music).toHaveAttribute('aria-pressed', 'false');
  await music.click();
  await expect.poll(peak).toBeGreaterThan(0.01);
  await expect(music).toHaveAttribute('aria-pressed', 'true');
  await music.click();
  await expect.poll(peak).toBe(0);
  await page.reload();
  await page.getByRole('button', { name: 'Switch language' }).click();
  await expect(music).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(peak).toBe(0);
  await music.click();
  await expect.poll(peak).toBeGreaterThan(0.01);
  await expect(page).toHaveURL('/');
  await page.reload();
  await page.getByRole('button', { name: 'Switch language' }).click();
  await expect(music).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(peak).toBeGreaterThan(0.01);
});
