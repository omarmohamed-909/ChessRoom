import * as T from 'three';

// One dynamic batch for all simultaneous Effekseer sprites, including a tile wave.
// Use world-space quads, so actors, name tags and gate symbols stay unobscured.
const limit = 12;
export function arenaPulses(scene: T.Scene) {
  const pool = Array.from({ length: limit }, () => ({
    start: 0,
    duration: 0,
    x: 0,
    z: 0,
    size: 0,
    tint: new T.Color(),
  }));
  const geometry = new T.BufferGeometry();
  function buffer(name: string, components: number) {
    const attribute = new T.BufferAttribute(new Float32Array(limit * 4 * components), components);
    attribute.setUsage(T.DynamicDrawUsage);
    geometry.setAttribute(name, attribute);
    return attribute;
  }
  const positions = buffer('position', 3),
    uv = buffer('uv', 2),
    colors = buffer('color', 3);
  geometry.setIndex(
    pool.flatMap((_, i) => {
      const v = i * 4;
      return [v, v + 2, v + 1, v + 2, v + 3, v + 1];
    }),
  );
  const material = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: T.AdditiveBlending,
  });
  const batch = new T.Mesh(geometry, material);
  batch.frustumCulled = false;
  batch.visible = false;
  scene.add(batch);
  let cursor = 0,
    ready = false;
  return {
    reset() {
      for (const p of pool) p.duration = 0;
      batch.visible = false;
    },
    emit(
      x: number,
      z: number,
      start: number,
      tint: T.ColorRepresentation,
      size: number,
      duration = 370,
    ) {
      const p = pool[cursor];
      cursor = (cursor + 1) % limit;
      p.x = x;
      p.z = z;
      p.start = start;
      p.size = size;
      p.duration = duration;
      p.tint.set(tint);
    },
    draw(now: number) {
      if (!material.map) {
        material.map = new T.TextureLoader().load('/arena-fx/relay.webp', () => {
          ready = true;
        });
        material.map.colorSpace = T.SRGBColorSpace;
      }
      if (!ready) return;
      let n = 0;
      for (const p of pool) {
        const age = now - p.start;
        if (!p.duration || age < 0 || age >= p.duration) continue;
        const frame = Math.floor((16 * age) / p.duration);
        for (let corner = 0; corner < 4; corner++) {
          const u = corner % 2,
            v = corner >> 1;
          positions.setXYZ(n, p.x + (u - 0.5) * p.size, 0.094, p.z + (v - 0.5) * p.size);
          uv.setXY(n, ((frame % 4) + u) / 4, 1 - ((frame >> 2) + v) / 4);
          colors.setXYZ(n++, p.tint.r, p.tint.g, p.tint.b);
        }
      }
      batch.visible = n > 0;
      if (!n) return;
      geometry.setDrawRange(0, (n / 4) * 6);
      positions.needsUpdate = uv.needsUpdate = colors.needsUpdate = true;
    },
  };
}
