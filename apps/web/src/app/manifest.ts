import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'CHAOS ROOM — أوضة الفوضى',
    short_name: 'CHAOS ROOM',
    description:
      'لعبة حفلات جماعية لـ ٢–٦ لاعبين. صوّت برجليك والعب مع أصحابك.',
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#0c0e13',
    theme_color: '#0c0e13',
    lang: 'ar',
    dir: 'rtl',
    icons: [
      {
        src: '/pwa-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/pwa-512.png',
        sizes: '512x512',
        type: 'image/png',
      },
      {
        src: '/pwa-maskable.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
