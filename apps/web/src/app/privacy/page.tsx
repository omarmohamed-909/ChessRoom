import type { Metadata } from 'next';
import LegalPage from '../../components/LegalPage';

export const metadata: Metadata = {
  title: 'سياسة الخصوصية · Privacy Policy',
  description:
    'تعرف على كيفية حماية CHAOS ROOM لخصوصيتك وبيانات جلسات الضيوف ونتائج الماتشات · Learn how CHAOS ROOM handles guest cookies, match summaries, and optional Google account linking.',
};

export default function PrivacyRoute() {
  return <LegalPage kind="privacy" />;
}
