import * as T from 'three';
import type { GameKind } from '@chaos/shared';

// The exported panels have no UVs. Project the top face once per shared geometry,
// before batching, so decoration moves with the falling tiles.
function finishFloor(kind: GameKind, source: T.Group, map: T.Texture) {
  const panels = new Set<T.BufferGeometry>();
  const finishes = new Map<T.MeshStandardMaterial, T.MeshStandardMaterial>();
  source.traverse((part) => {
    if (!(part instanceof T.Mesh) || !(part.material instanceof T.MeshStandardMaterial)) return;
    if (kind === 'tiles' ? part.material.name !== 'Ceramic' : !part.name.startsWith('Paver'))
      return;
    const geometry: T.BufferGeometry = part.geometry;
    if (!panels.has(geometry)) {
      panels.add(geometry);
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      const positions = geometry.getAttribute('position');
      const uv = new T.BufferAttribute(new Float32Array(positions.count * 2), 2);
      for (let i = 0; i < positions.count; i++) {
        uv.setXY(
          i,
          (positions.getX(i) - min.x) / (max.x - min.x),
          (positions.getZ(i) - min.z) / (max.z - min.z),
        );
      }
      geometry.setAttribute('uv', uv);
    }
    // Gate columns and paving can share the same Blender material.
    let finish = finishes.get(part.material);
    if (!finish) {
      finish = part.material.clone() as T.MeshStandardMaterial;
      finish.map = map;
      finishes.set(part.material, finish);
    }
    part.material = finish;
  });
  return finishes.values();
}

export function decorateFloor(kind: GameKind, source: T.Group) {
  // A white texel preserves the original palette even on a missing/slow download.
  const placeholder = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  placeholder.needsUpdate = true;
  const panels = finishFloor(kind, source, placeholder);
  new T.ImageLoader().load('/arena-fx/' + kind + '.webp', (image) => {
    // WebGL storage dimensions are immutable once the placeholder has been drawn.
    const map = new T.Texture(image);
    map.needsUpdate = true;
    for (const panel of panels) panel.map = map;
    placeholder.dispose();
  });
}
