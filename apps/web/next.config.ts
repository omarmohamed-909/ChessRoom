import type { NextConfig } from 'next';
const config: NextConfig = {
  transpilePackages: ['@chaos/shared'],
  devIndicators: false,
  async headers() {
    return [{
      source: '/sw.js',
      headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }],
    }];
  },
};
export default config;
