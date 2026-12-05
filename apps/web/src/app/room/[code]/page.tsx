import type { Metadata } from 'next';
import App from '../../../components/App';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const clean = /^[A-Z2-9]{6}$/i.test(code) ? code.toUpperCase() : null;
  if (!clean) return {};
  const title = `أوضة ${clean} — ادخل العب مع صحابك`;
  const description = `دعوة خاصة لأوضة ${clean} في CHAOS ROOM! ادخل من المتصفح فوراً والعب ٣ جولات سريعة · Join private room ${clean} in CHAOS ROOM.`;
  return {
    title,
    description,
    openGraph: {
      title: `${title} · CHAOS ROOM`,
      description,
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} · CHAOS ROOM`,
      description,
    },
  };
}

export default function RoomPage() {
  return <App />;
}
