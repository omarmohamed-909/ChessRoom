import type { FREE_SKINS, Skin } from '@chaos/shared';

export const trailColors = {
  comet: ['#ff773f', '#ffe365'],
  polar: ['#44edff', '#ebfcff'],
  pulse: ['#d19aff', '#ff69b7'],
} as const;

export const cast = {
  classic: { ar: 'بولت', en: 'Bolt', color: 3 },
  sprout: { ar: 'شوكت', en: 'Prickle', color: 0 },
  crown: { ar: 'زئرو', en: 'Roary', color: 4 },
  headphones: { ar: 'دي جي لَسعة', en: 'DJ Sting', color: 1 },
  ninja: { ar: 'خفّوش', en: 'Batzo', color: 2 },
  bunny: { ar: 'زنبرك', en: 'Boing', color: 5 },
  orbit: { ar: 'مدار', en: 'Orbit', color: 1 },
  ember: { ar: 'شرارة', en: 'Ember', color: 2 },
} satisfies Record<(typeof FREE_SKINS)[number], { ar: string; en: string; color: number }>;

export function previewColor(skin: Skin) {
  if (skin === 'frost') return 3;
  if (skin === 'volt') return 4;
  return skin in cast ? cast[skin as keyof typeof cast].color : 0;
}
