import * as T from 'three';
import type { ArcadeGame } from '@chaos/shared';
import { drawField, type Paint, type Shape, type Field } from './arcadeArt';

const themes = {
  laser: [0x282456, 0x9359ff, 0x4ff0ff],
  racing: [0x43233c, 0xff4a16, 0xffb627],
  coins: [0x143449, 0x20b69c, 0xffd35c],
  ice: [0x104470, 0x5589ed, 0x7dfaff],
  meteors: [0x2f1837, 0xff4b37, 0xff9d50],
};

// One instanced draw per shape, no per-object lights or network traffic.
function batch(group: T.Group) {
  const matrix = new T.Object3D(),
    tint = new T.Color();
  const pool = new Map<Shape, T.InstancedMesh>();
  const get = (shape: Shape) => {
    let mesh = pool.get(shape);
    if (mesh) return mesh;
    const geo =
      shape === 'ring'
        ? new T.RingGeometry(0.46, 0.5, 40).rotateX(-Math.PI / 2)
        : shape === 'coin'
          ? new T.CylinderGeometry(0.5, 0.5, 1, 18).rotateX(Math.PI / 2)
          : shape === 'disk'
            ? new T.CylinderGeometry(0.5, 0.5, 1, 36)
            : shape === 'stone'
              ? new T.IcosahedronGeometry(0.5, 0)
              : shape === 'shard'
                ? new T.OctahedronGeometry(0.5)
                : new T.BoxGeometry();
    const material = ['glow', 'disk', 'ring'].includes(shape)
      ? new T.MeshBasicMaterial({ toneMapped: false })
      : new T.MeshStandardMaterial({
          roughness: 0.56,
          metalness: shape === 'coin' ? 0.55 : 0.17,
          flatShading: true,
        });
    mesh = new T.InstancedMesh(geo, material, shape === 'glow' ? 128 : 80);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    pool.set(shape, mesh);
    group.add(mesh);
    return mesh;
  };
  const draw: Paint = (shape, color, x, y, height, width, depth, thickness, angle = 0) => {
    const mesh = get(shape);
    const index = mesh.count++;
    matrix.position.set(x - 6, height, y - 4);
    matrix.rotation.set(shape === 'stone' ? 0.41 : shape === 'coin' ? -0.25 : 0, angle, 0);
    matrix.scale.set(width, thickness, depth);
    matrix.updateMatrix();
    mesh.setMatrixAt(index, matrix.matrix);
    mesh.setColorAt(index, tint.setHex(color));
  };
  return {
    draw,
    reset() {
      for (const mesh of pool.values()) mesh.count = 0;
    },
    commit() {
      for (const mesh of pool.values()) {
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
  };
}

export function arcadeArena(world: T.Group, gameplay: T.Group, kind: ArcadeGame) {
  const [base, rim, neon] = themes[kind];
  const stage = batch(world);
  const draw = stage.draw;
  const floorMat = new T.MeshBasicMaterial({ color: base, toneMapped: false });
  const floor = new T.Mesh(new T.PlaneGeometry(12, 8), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.012;
  world.add(floor);
  const texture = new T.TextureLoader().load('/arena-fx/' + kind + '.webp', () => {
    floorMat.color.setHex(0xffffff);
    floorMat.map = texture;
    floorMat.needsUpdate = true;
  });
  texture.colorSpace = T.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = T.LinearFilter;
  const key = new T.PointLight(neon, 5.5, 8);
  key.position.set(-3, 2, -3);
  world.add(key);
  draw('bar', base, 6, 4, -0.43, 12.5, 8.5, 0.8);
  for (const side of [-1, 1]) {
    const z = 4 + 4.08 * side,
      x = 6 + 6.08 * side;
    draw('glow', rim, 6, z, -0.014, 12.39, 0.14, 0.07);
    draw('glow', rim, x, 4, -0.014, 0.14, 8.22, 0.07);
    draw('glow', neon, 6, z + side * 0.18, -0.43, 12.5, 0.05, 0.12);
    draw('glow', neon, x + side * 0.18, 4, -0.43, 0.05, 8.55, 0.12);
    for (let i = 0; i < 9; i++) {
      draw('glow', neon, 0.66 + 1.34 * i, z, 0.025, 0.5, 0.11, 0.04);
      const u = i + side;
      const h = 0.4 + Math.abs(Math.sin(u * 62.5)) * 1.8;
      const px = x + side * (0.56 + 0.34 * Math.sin(i * 2.3));
      if (kind === 'ice') {
        draw('shard', i % 2 ? 0x82e5ff : 0x6581fe, px, i, -0.24, 0.85, h * 0.47, h * 1.44, 0.6 * i);
        draw('shard', 0x8cdfff, i * 1.6, -0.49, -0.13, 0.91, 0.62, h * 1.28, 0.8 * i);
      } else if (kind === 'racing' || kind === 'meteors') {
        draw('stone', i % 2 ? 0x59274b : 0x351939, px, i, -0.42, h, 1.2, h * 1.4, i);
        draw('shard', neon, px, i, 0.25, 0.18, 0.23, 0.75, i);
        draw('stone', 0x55233a, i * 1.52, -0.85, -0.8, 2.4, 1.3, h * 1.66, i);
      } else {
        draw('bar', base, px, i, -0.6, 0.72, 0.79, h + 0.5);
        draw('glow', i % 2 ? neon : rim, px, i, h / 2 - 0.32, 0.54, 0.6, 0.08);
        if (kind === 'coins' && !(i % 2)) draw('coin', neon, px, i, h / 2, 0.64, 0.14, 0.64, 0.48);
      }
    }
  }
  if (kind === 'laser' || kind === 'meteors') {
    for (let i = 0; i < 60; i++) {
      const x = ((i * 13.731) % 19) - 3.5,
        y = ((i * i * 2.57) % 16) - 5;
      if (x >= -0.4 && x <= 12.4 && y >= -0.4 && y <= 8.4) continue;
      draw('glow', i % 2 ? 0xdbdcff : neon, x, y, -0.6, 0.06, 0.06, i % 4 === 0 ? 0.19 : 0.065);
    }
    draw('stone', kind === 'laser' ? 0x8362ff : 0xfb7849, 12.85, -1.08, -0.15, 2.38, 2.38, 2.38);
    draw('ring', neon, 12.85, -1.08, -0.09, 3.66, 2.72, 0.1);
  }
  stage.commit();
  const props = batch(gameplay);
  return (state: Field, ms: number, lite: boolean) => {
    key.visible = !lite;
    if (!lite) key.position.x = 3.5 * Math.sin(ms / 2500);
    props.reset();
    drawField(props.draw, state, ms, lite);
    props.commit();
  };
}
