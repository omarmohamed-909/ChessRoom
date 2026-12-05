import { renderOgCard } from '../../../lib/ogImage';

export const alt = 'CHAOS ROOM — Room Invite';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function RoomOpenGraphImage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return renderOgCard(code);
}
