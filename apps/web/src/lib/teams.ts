import type { Team } from '@chaos/shared';

export const teamColors = { blue: '#69d8ff', orange: '#ffac61' };

// Keep contributions in score order within a team, including on a draw.
export function byTeam(winner: Team | null) {
  const first = winner ?? 'blue';
  return (a: { team?: Team }, b: { team?: Team }) =>
    Number(b.team === first) - Number(a.team === first);
}

export function teamName(team: Team, lang: 'ar' | 'en') {
  if (lang === 'ar') return team === 'blue' ? 'الأزرق' : 'البرتقالي';
  return team === 'blue' ? 'Blue' : 'Orange';
}
