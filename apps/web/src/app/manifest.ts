import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'CHAOS ROOM — أوضة الفوضى',
    short_name: 'CHAOS ROOM',
    description:
      'لعبة حفلات جماعية في المتصفح لـ ٢–٦ صحاب. صوّت برجليك على القوانين والعب ٣ جولات سريعة.',
    start_url: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#0c0e13',
    theme_color: '#0c0e13',
    lang: 'ar',
    dir: 'rtl',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
      {
        src: '/apple-icon',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
  };
}
