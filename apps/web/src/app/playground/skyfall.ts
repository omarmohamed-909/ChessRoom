import * as T from 'three';
import { CONFIG, scheduleTiles, seeded, fallsThrough, type Point, type Tile } from '@chaos/shared';

const count = CONFIG.rows * CONFIG.cols;
const warning = CONFIG.tileWarningMs;
const dropMs = 410;
const at = (i: number) => (i % CONFIG.cols) - (CONFIG.cols - 1) / 2;
const depth = (i: number) => Math.floor(i / CONFIG.cols) - (CONFIG.rows - 1) / 2;

function schedule(rule: 0 | 1) {
  return scheduleTiles(0, rule, seeded(707)).sort((a, b) => a.y - b.y || a.x - b.x);
}

export function buildReactor(scene: T.Object3D, source: T.Group) {
  const cartridge = source.getObjectByName('Cartridge');
  if (!cartridge) throw Error('Skyfall cartridge missing');
  cartridge.removeFromParent();
  batchScenery(scene,source);
  cartridge.updateMatrixWorld(true);
  const layers: { mesh: T.InstancedMesh; local: T.Matrix4; face: boolean }[] = [];
  cartridge.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    const face = node.material.name === 'Ceramic';
    if (face) node.material.color.set(0xffffff);
    const mesh = new T.InstancedMesh(node.geometry, node.material, count);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    layers.push({ mesh, local: node.matrixWorld.clone(), face });
  });
  const cracks = new T.InstancedMesh(
    new T.BoxGeometry(0.068, 0.016, 0.68),
    new T.MeshBasicMaterial({ color: 0x300f23 }),
    count * 2,
  );
  cracks.frustumCulled = false;
  scene.add(cracks);
  const plates = [0x79b3ce, 0x6292bb, 0xffac26, 0xff3635].map((c) => new T.Color(c));
  const transform = new T.Matrix4(),
    temp = new T.Matrix4();
  const lamps = [
    [0x3ddcff, -5, 3, -3, 52],
    [0xa657ff, 5, 3, -2, 55],
    [0xff9247, 1, 3, 5, 29],
  ].map(([color, x, y, z, intensity]) => {
    const lamp = new T.PointLight(color, intensity, 10);
    lamp.position.set(x, y, z);
    scene.add(lamp);
    return lamp;
  });
  let tiles:Tile[] = [];
  function draw(now: number, reduced: boolean, snapshot: readonly Tile[] = tiles) {
    let marks = 0,
      visible = 0,
      remaining = 0;
    for (const tile of snapshot) {
      // The server sorts by fall time. Coordinates identify the physical cartridge.
      const i = tile.y * CONFIG.cols + tile.x;
      const left = tile.fallsAt - now;
      const drop = left > 0 ? 0 : reduced ? 1 : Math.min(1, -left / dropMs);
      const danger = left > 0 && left <= warning;
      const urgent = left < 550;
      const x = at(i),
        z = depth(i);
      if (left > 0) remaining++;
      if (drop === 1) continue;
      const shake = danger && urgent && !reduced ? 0.028 * Math.sin(now * 0.048) : 0;
      transform
        .makeRotationX(drop * (i % 2 ? 1.65 : -1.65))
        .setPosition(x, shake - 11 * drop * drop, z);
      for (const { mesh, local, face } of layers) {
        mesh.setMatrixAt(visible, temp.multiplyMatrices(transform, local));
        if (face)
          mesh.setColorAt(visible, plates[danger ? (urgent ? 3 : 2) : (tile.x + tile.y) % 2]);
      }
      visible++;
      if (danger) {
        for (const sign of [-1, 1]) {
          temp.makeRotationY((sign * Math.PI) / 4).setPosition(x, shake + 0.015, z);
          cracks.setMatrixAt(marks++, temp);
        }
      }
    }
    cracks.count = marks;
    cracks.instanceMatrix.needsUpdate = true;
    for (const { mesh } of layers) {
      mesh.count = visible;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    lamps[2].intensity = reduced ? 29 : 29 + 4 * Math.sin(now * 0.003);
    return remaining;
  }
  return {
    reset(rule: 0 | 1) {
      tiles = schedule(rule);
    },
    draw,
    step(pos: Point, now: number, dashing: boolean) {
      const tile = tiles[Math.floor(pos.y) * CONFIG.cols + Math.floor(pos.x)];
      return fallsThrough(tile, now, 0, dashing);
    },
  };
}

// Repeated Blender meshes share one draw call.
export function batchScenery(scene:T.Object3D, source:T.Group) {
  source.updateMatrixWorld(true);
  const groups = new Map<T.BufferGeometry, T.Mesh[]>();
  source.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    const list = groups.get(node.geometry) ?? [];
    list.push(node);
    groups.set(node.geometry, list);
  });
  for (const list of groups.values()) {
    const { geometry, material } = list[0];
    const batch = new T.InstancedMesh(geometry, material, list.length);
    list.forEach((mesh, i) => batch.setMatrixAt(i, mesh.matrixWorld));
    scene.add(batch);
  }
}
