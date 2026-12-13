// Allocate the most central pedestals first. Equal scores share a height.
export function podiumOrder<P extends { score: number }>(players: readonly P[]) {
  const center = (players.length - 1) / 2;
  const slots = players
    .map((_, i) => i)
    .sort((a, b) => Math.abs(a - center) - Math.abs(b - center));
  const sorted = [...players].sort((a, b) => b.score - a.score);
  return slots.map((_, i) => {
    const player = sorted[slots.indexOf(i)];
    return { ...player, rank: 1 + sorted.findIndex((p) => p.score === player.score) };
  });
}
