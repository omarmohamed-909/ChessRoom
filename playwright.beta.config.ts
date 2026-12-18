import { randomUUID } from 'node:crypto';
import { defineConfig } from '@playwright/test';

process.env.CHAOS_E2E_ISOLATED = '1';
process.env.BETA_INVITE_CODE ||= randomUUID();
const { default: base } = await import('./playwright.config');
export default defineConfig(base, {
  testDir: 'tests/closed-beta',
  outputDir: 'test-results/closed-beta',
});
