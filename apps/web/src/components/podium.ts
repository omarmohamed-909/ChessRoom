import type { Object3D } from 'three';

// Blender names both the scene and the pedestal "Podium". GLTFLoader can
// rename the child, so locate its column before batching the background.
export function detachPedestal(scene: Object3D) {
  const template = scene.getObjectByName('Column')?.parent;
  if (!template || template === scene) throw new Error('Missing podium template');
  return template.removeFromParent();
}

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
