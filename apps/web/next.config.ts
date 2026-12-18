import type { NextConfig } from 'next';
const config: NextConfig = {
  env: { NEXT_PUBLIC_BETA_GATE: process.env.BETA_INVITE_CODE?.trim() ? '1' : '0' },
  transpilePackages: ['@chaos/shared'],
  devIndicators: false,
  ...(process.env.NEXT_PUBLIC_VERCEL_TRIAL === '1' && { images: { unoptimized: true } }),
  ...(process.env.CHAOS_E2E_ISOLATED === '1' && { distDir: '.next/e2e' }),
  async headers() {
    return [{
      source: '/sw.js',
      headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }],
    }];
  },
};
export default config;
