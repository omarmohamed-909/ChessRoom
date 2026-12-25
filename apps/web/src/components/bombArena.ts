import * as T from 'three';
import { paintBombFloor } from './bombFloor';
import { MAX_PUFFS, PLUME_MS, samplePlume } from './bombEffects';
import type { Snapshot, Point } from '@chaos/shared';

export function bombProp() {
  const bomb = new T.Group();
  const ball = new T.Mesh(
    new T.SphereGeometry(0.38, 20, 14),
    new T.MeshStandardMaterial({ color: 0x302741, metalness: 0.32, roughness: 0.31 }),
  );
  const gold = new T.MeshBasicMaterial({ color: 0xffbc55, toneMapped: false });
  const cap = new T.Mesh(new T.CylinderGeometry(0.14, 0.15, 0.13, 12), gold);
  cap.position.y = 0.38;
  const fuse = new T.Mesh(
    new T.TubeGeometry(
      new T.QuadraticBezierCurve3(
        new T.Vector3(0, 0.44, 0),
        new T.Vector3(0, 0.76, 0),
        new T.Vector3(0.23, 0.69, 0),
      ),
      6,
      0.03,
      5,
      false,
    ),
    gold,
  );
  const band = new T.Mesh(
    new T.TorusGeometry(0.37, 0.045, 6, 20),
    new T.MeshBasicMaterial({ color: 0xff3d39, toneMapped: false }),
  );
  band.rotation.x = Math.PI / 2;
  const ember = new T.Mesh(
    new T.OctahedronGeometry(0.115),
    new T.MeshBasicMaterial({ color: 0xffff95, toneMapped: false }),
  );
  ember.position.set(0.23, 0.69, 0);
  bomb.add(ball, cap, band, fuse, ember);
  bomb.rotation.z = -0.4;
  return { bomb, ember, band };
}

// Paint two alpha masks once. Keep all of the smoke and flame in one draw call.
function plumeAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const c = canvas.getContext('2d')!;
  const smoke = c.createRadialGradient(34, 45, 4, 34, 34, 33);
  smoke.addColorStop(0, '#858585');
  smoke.addColorStop(0.8, '#ffffffed');
  smoke.addColorStop(1, '#ffffff55');
  c.fillStyle = smoke;
  c.beginPath();
  c.moveTo(14, 49);
  c.bezierCurveTo(-3, 46, 1, 26, 11, 23);
  c.bezierCurveTo(10, 9, 27, 2, 36, 12);
  c.bezierCurveTo(46, 4, 59, 16, 55, 28);
  c.bezierCurveTo(67, 36, 59, 54, 46, 51);
  c.bezierCurveTo(38, 65, 16, 61, 14, 49);
  c.fill();
  c.translate(64, 0);
  c.fillStyle = '#fff';
  c.shadowColor = '#fff9';
  c.shadowBlur = 4;
  c.beginPath();
  c.moveTo(32, 60);
  c.bezierCurveTo(12, 60, 2, 41, 13, 25);
  c.quadraticCurveTo(12, 33, 20, 36);
  c.bezierCurveTo(16, 19, 36, 16, 32, 2);
  c.bezierCurveTo(51, 16, 36, 25, 45, 34);
  c.quadraticCurveTo(51, 31, 50, 20);
  c.bezierCurveTo(67, 44, 50, 61, 32, 60);
  c.fill();
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

function makePlume(world: T.Group) {
  const geometry = new T.BufferGeometry();
  function buffer(name: string, n: number) {
    const attr = new T.BufferAttribute(new Float32Array(MAX_PUFFS * 4 * n), n);
    attr.setUsage(T.DynamicDrawUsage);
    geometry.setAttribute(name, attr);
    return attr;
  }
  const positions = buffer('position', 3),
    uv = buffer('uv', 2),
    colors = buffer('color', 3);
  geometry.setIndex(
    Array.from({ length: MAX_PUFFS }, (_, i) => {
      const k = i * 4;
      return [k, k + 1, k + 2, k + 2, k + 1, k + 3];
    }).flat(),
  );
  const material = new T.MeshBasicMaterial({
    map: plumeAtlas(),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const cloud = new T.Mesh(geometry, material);
  cloud.name = 'BombPlume';
  cloud.frustumCulled = false;
  cloud.visible = false;
  world.add(cloud);
  const tint = new T.Color();
  let count = 0;
  function put(x: number, height: number, width: number, size: number, color: number) {
    tint.setHex(color);
    const fire = color >= 0xff0000;
    for (let corner = 0; corner < 4; corner++) {
      const u = corner % 2,
        v = corner >> 1;
      const h = (v - 0.5) * size;
      // Billboard up vector matches the arena camera at (0,14,10).
      positions.setXYZ(
        count,
        x + (u - 0.5) * width + (fire ? x * h * 0.32 : 0),
        height + 0.581 * h,
        -0.814 * h,
      );
      uv.setXY(count, 0.5 * ((fire ? 1 : 0) + (x < 0 ? 1 - u : u)), v);
      colors.setXYZ(count++, tint.r, tint.g, tint.b);
    }
  }
  return (out: Point | undefined, age: number, lite: boolean) => {
    cloud.visible = false;
    if (!out) return;
    count = 0;
    samplePlume(age, lite, put);
    if (!count) return;
    cloud.position.set(out.x - 6, 0.05, out.y - 4);
    material.opacity = Math.min(1, (PLUME_MS - age) / 300);
    geometry.setDrawRange(0, (count / 4) * 6);
    positions.needsUpdate = uv.needsUpdate = colors.needsUpdate = true;
    cloud.visible = true;
  };
}

export function bombArena(world: T.Group) {
  const plume = makePlume(world);
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 600;
  paintBombFloor(canvas.getContext('2d')!);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const deck = new T.Mesh(
    new T.PlaneGeometry(15, 9.375),
    new T.MeshBasicMaterial({ map, toneMapped: false }),
  );
  deck.rotation.x = -Math.PI / 2;
  deck.position.y = -0.012;
  const { bomb, ember, band } = bombProp();
  const halo = new T.Mesh(new T.RingGeometry(0.65, 0.73, 36), band.material);
  halo.rotation.x = -Math.PI / 2;
  // One short ring on the lite renderer, which skips the full particle atlas.
  const shock = new T.Mesh(
    new T.RingGeometry(0.72, 1, 24),
    new T.MeshBasicMaterial({
      color: 0xffad4f,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  shock.rotation.x = -Math.PI / 2;
  world.add(deck, bomb, halo, shock);
  bomb.visible = halo.visible = shock.visible = false;
  let previous = -1;
  return ({
    state,
    serverNow,
    reduced,
    motionEnabled,
    predicted,
    playerId,
    delta = 16,
  }: {
    state: Snapshot;
    serverNow: number;
    reduced: boolean;
    motionEnabled?: boolean;
    predicted?: Point;
    playerId: string;
    delta?: number;
  }) => {
    const age = serverNow - (state.bomb?.blastAt ?? -Infinity);
    const out =
      motionEnabled && age >= 0 && age < PLUME_MS
        ? state.players.find((p) => p.color === state.bomb?.blastColor)
        : undefined;
    plume(out, age, reduced);
    shock.visible = !!out && reduced && age < 500;
    if (out && shock.visible) {
      shock.position.set(out.x - 6, 0.06, out.y - 4);
      shock.material.opacity = 1 - age / 500;
      shock.scale.setScalar(0.35 + (age / 500) * 1.65);
    }
    const holder =
      state.game === 'bomb' && state.phase === 'playing'
        ? state.players.find((p) => p.alive && p.color === state.bomb?.holder)
        : undefined;
    bomb.visible = halo.visible = !!holder;
    if (!holder) {
      previous = -1;
      return;
    }
    const local = holder.id === playerId;
    const at = local && predicted ? predicted : holder;
    const f = local || previous !== holder.color ? 1 : 1 - Math.exp(-delta / 65);
    previous = holder.color;
    halo.position.x += (at.x - 6 - halo.position.x) * f;
    halo.position.z += (at.y - 4 - halo.position.z) * f;
    halo.position.y = 0.045;
    const urgent = state.endsAt - serverNow <= 2000;
    const pulse = reduced ? 0 : Math.sin(serverNow / (urgent ? 68 : 145));
    const side = at.x > 10.8 ? -1 : 1;
    bomb.position.set(halo.position.x + side * 0.57, 0.92 + pulse * 0.07, halo.position.z + 0.14);
    bomb.scale.setScalar(0.89 + pulse * 0.065);
    ember.scale.setScalar(1.3 + pulse * 0.6);
    halo.scale.setScalar(1 + pulse * 0.07);
    band.material.color.setHex(urgent ? 0xff3932 : 0xff9345);
  };
}
