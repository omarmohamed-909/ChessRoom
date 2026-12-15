import type { FREE_SKINS, Skin } from '@chaos/shared';

export const cast = {
  classic: { ar: 'بولت', en: 'Bolt', color: 3 },
  sprout: { ar: 'شوكت', en: 'Prickle', color: 0 },
  crown: { ar: 'زئرو', en: 'Roary', color: 4 },
  headphones: { ar: 'دي جي لَسعة', en: 'DJ Sting', color: 1 },
  ninja: { ar: 'خفّوش', en: 'Batzo', color: 2 },
  bunny: { ar: 'زنبرك', en: 'Boing', color: 5 },
} satisfies Record<(typeof FREE_SKINS)[number], { ar: string; en: string; color: number }>;

export function previewColor(skin: Skin) {
  return skin in cast ? cast[skin as keyof typeof cast].color : 0;
}
