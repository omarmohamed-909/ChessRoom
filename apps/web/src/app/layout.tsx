import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/cairo/wght.css';
import '@fontsource-variable/space-grotesk/wght.css';
import './globals.css';
import './arcade.css';

function resolveWebBase() {
  const raw =
    process.env.NEXT_PUBLIC_WEB_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : 'http://localhost:3000');
  try {
    return new URL(raw);
  } catch {
    return new URL('http://localhost:3000');
  }
}

export const viewport: Viewport = {
  themeColor: '#0c0e13',
  colorScheme: 'dark',
};

export const metadata: Metadata = {
  metadataBase: resolveWebBase(),
  title: {
    default: 'CHAOS ROOM — أوضة الفوضى',
    template: '%s · CHAOS ROOM',
  },
  description:
    'قوانينكم. فوضاكم. لعبة حفلات سريعة ليك ولصحابك. صوّت برجليك، اقلب القاعدة، والعب تاني.',
  applicationName: 'CHAOS ROOM',
  openGraph: {
    type: 'website',
    siteName: 'CHAOS ROOM',
    title: 'CHAOS ROOM — أوضة الفوضى',
    description:
      'لعبة حفلات جماعية في المتصفح لـ ٢–٦ صحاب. صوّت برجليك على القوانين والعب ٣ جولات سريعة من غير تحميل.',
    locale: 'ar_EG',
    alternateLocale: ['en_US'],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CHAOS ROOM — أوضة الفوضى',
    description:
      '2–6 friends. Vote on the rules with your feet across 3 quick browser rounds — Arabic & English.',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
