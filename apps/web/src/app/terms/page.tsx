import type { Metadata } from 'next';
import LegalPage from '../../components/LegalPage';

export const metadata: Metadata = {
  title: 'شروط الاستخدام · Terms of Use',
  description:
    'شروط الاستخدام وقواعد اللعب النظيف في CHAOS ROOM · Terms of use, fair play rules, and open-source notices for CHAOS ROOM.',
};

export default function TermsRoute() {
  return <LegalPage kind="terms" />;
}
