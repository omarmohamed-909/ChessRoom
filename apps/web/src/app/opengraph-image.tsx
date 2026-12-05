import { renderOgCard } from '../lib/ogImage';

export const alt = 'CHAOS ROOM — أوضة الفوضى';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return renderOgCard();
}
