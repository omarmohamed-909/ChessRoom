import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BATTERY_TRAPS,
  CONFIG,
  isArcade,
  SYMBOLS,
  ZONE_GRACE,
  batteryDock,
  safeZone,
  trapPhase,
  voteZone,
  type GameKind,
  type Snapshot,
} from '@chaos/shared';
import { batchScenery, buildReactor } from '../app/playground/skyfall';
import { decorateFloor } from './arenaFinish';
import { pushArena } from './pushArena';
import { bombArena } from './bombArena';
import { arcadeArena } from './arcadeArena';

type Live = { state: Snapshot; serverNow: number; playerId: string; reduced: boolean };
type Update = (frame: Live) => void;

function lamp(parent: T.Group, color: number, x: number, z: number, power: number) {
  const light = new T.PointLight(color, power, 11);
  light.position.set(x, 3.6, z);
  parent.add(light);
  return light;
}
function paint(parent: T.Group, color: number, opacity = 1) {
  const part = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      color,
      transparent: opacity < 1,
      opacity,
      depthWrite: opacity === 1,
      toneMapped: false,
    }),
  );
  part.rotation.x = -Math.PI / 2;
  parent.add(part);
  return (x: number, z: number, w: number, h: number, y = 0.04) => {
    part.position.set(x, y, z);
    part.scale.set(w, h, 1);
    return part;
  };
}
function outline(parent: T.Group, color: number) {
  const lines = Array.from({ length: 4 }, () => paint(parent, color));
  return (x: number, z: number, w: number, h: number) => {
    const t = 0.054;
    lines[0](x - w / 2, z, t, h, 0.068);
    lines[1](x + w / 2, z, t, h, 0.068);
    lines[2](x, z - h / 2, w + t, t, 0.068);
    lines[3](x, z + h / 2, w + t, t, 0.068);
  };
}

function garden(parent: T.Group): Update {
  lamp(parent, 0xf9489c, 5, -2, 35);
  lamp(parent, 0x369aff, -5, 2, 42);
  const boundary = outline(parent, 0x70ff9d);
  const masks = Array.from({ length: 4 }, () => paint(parent, 0xac1253, 0.5));
  const cross = [paint(parent, 0xffffff), paint(parent, 0xffffff)];
  const fireflies = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.034),
    new T.MeshBasicMaterial({ color: 0xffeda9 }),
    40,
  );
  fireflies.frustumCulled = false;
  parent.add(fireflies);
  const matrix = new T.Matrix4();
  return ({ state, serverNow, playerId, reduced }) => {
    const t = reduced ? 0 : serverNow / 1300;
    for (let i = 0; i < fireflies.count; i++) {
      const size = 0.8 + 0.4 * Math.cos(t * 2 + i * 19);
      matrix
        .makeScale(size, size, size)
        .setPosition(
          5.8 * Math.sin(i * 12.3 + 0.06 * Math.cos(t)),
          0.34 + 0.28 * Math.cos(i + t),
          (i % 2 ? 1 : -1) * (4.21 + 0.86 * Math.abs(Math.sin(i * 7 + t * 0.22))),
        );
      fireflies.setMatrixAt(i, matrix);
    }
    fireflies.instanceMatrix.needsUpdate = true;
    const zone = safeZone(serverNow - state.phaseStartedAt, state.vote?.selected ?? 0);
    const x = zone.x - 6,
      z = zone.y - 4,
      w = zone.halfWidth * 2,
      h = zone.halfHeight * 2;
    const outside = state.players.find((p) => p.id === playerId && p.alive)?.outsideZoneSince;
    const exposure =
      outside === undefined ? 0 : T.MathUtils.clamp((serverNow - outside) / ZONE_GRACE, 0, 1);
    const a = x - w / 2,
      b = x + w / 2,
      c = z - h / 2,
      d = z + h / 2;
    for (const m of [
      masks[0]((a - 6) / 2, 0, a + 6, 8),
      masks[1]((b + 6) / 2, 0, 6 - b, 8),
      masks[2](x, (c - 4) / 2, w, c + 4),
      masks[3](x, (d + 4) / 2, w, 4 - d),
    ])
      m.material.opacity = 0.49 + exposure * 0.28;
    boundary(x, z, w, h);
    cross[0](x, z, 0.32, 0.045);
    cross[1](x, z, 0.045, 0.32);
  };
}

// One texture atlas per arena. The door symbols are the exact characters used in the HUD.
function badges(parent: T.Group, values: string[], size: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 128 * values.length;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 88px "Segoe UI Symbol", Arial, sans-serif';
  values.forEach((v, i) => ctx.fillText(v, i * 128 + 64, 66));
  const map = new T.CanvasTexture(canvas);
  return (x: number, y: number, z: number, color: number) => {
    const icon = new T.Mesh(
      new T.PlaneGeometry(size, size),
      new T.MeshBasicMaterial({
        map,
        transparent: true,
        color,
        toneMapped: false,
        depthWrite: false,
      }),
    );
    icon.position.set(x, y, z);
    icon.rotation.x = y < 0.2 ? -Math.PI / 2 : -Math.atan2(14, 10);
    parent.add(icon);
    let prev = -1;
    return (index: number, tint = color) => {
      icon.material.color.setHex(tint);
      if (prev === index) return;
      prev = index;
      const uv = icon.geometry.attributes.uv;
      for (let i = 0; i < 4; i++) uv.setX(i, (index + (i % 2)) / values.length);
      uv.needsUpdate = true;
    };
  };
}
function temple(parent: T.Group): Update {
  const left = lamp(parent, 0xff841c, -5, 0, 42);
  const right = lamp(parent, 0xff9826, 5, 0, 40);
  lamp(parent, 0x545aff, 0, -4, 26);
  const icon = badges(parent, [...SYMBOLS], 1.48);
  const gates = [0x64fffa, 0xffde58, 0xff70b2].map((c, i) => icon(i * 3 - 3, 1.15, -2.97, c));
  return ({ state, playerId, serverNow, reduced }) => {
    const t = reduced ? 0 : serverNow / 350;
    left.intensity = 42 + 4 * Math.sin(t) + 1.5 * Math.sin(3 * t);
    right.intensity = 40 + 3 * Math.sin(1.4 * t);
    const current = state.players.find((p) => p.id === playerId)?.doorStage ?? 0;
    const stage = state.doors[Math.min(current, 2)];
    if (stage) gates.forEach((show, i) => show(stage.symbols[i]));
  };
}

function foundry(parent: T.Group, cell: T.Object3D): Update {
  lamp(parent, 0x15ffa2, -5, -2, 38);
  lamp(parent, 0xff792b, 5, 2, 37);
  const dock = outline(parent, 0xbaff61),
    fill = paint(parent, 0x81ff46, 0.27),
    bar = paint(parent, 0xdeffb2);
  const future = new T.Group();
  parent.add(future);
  const next = outline(future, 0xffcc64);
  const icon = badges(parent, ['+', '!', '×'], 0.86);
  const traps = BATTERY_TRAPS.map(({ x, y, offset }) => {
    const ring = new T.Mesh(
      new T.RingGeometry(0.422, 0.5, 32),
      new T.MeshBasicMaterial({ toneMapped: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x - 6, 0.074, y - 4);
    parent.add(ring);
    const symbol = icon(x - 6, 0.122, y - 4, 0xffffff);
    return (ms: number) => {
      const phase = trapPhase(ms, offset);
      const i = phase === 'safe' ? 0 : phase === 'warning' ? 1 : 2;
      const tint = [0x7da9ad, 0xffcd43, 0xff4238][i];
      ring.material.color.setHex(tint);
      symbol(i, tint);
    };
  });
  cell.updateMatrixWorld(true);
  const layers: { batch: T.InstancedMesh; tint: boolean }[] = [];
  // Each active cell corresponds to an original spawn or a unit dropped from a player's inventory.
  const capacity = 24 + CONFIG.maxPlayers * Math.ceil(CONFIG.roundMs / 1200);
  const colors = [new T.Color(0xa3ff36), new T.Color(0xffbc19)];
  const grouped = new Map<
    T.Material,
    { parts: T.BufferGeometry[]; tint: boolean; mat: T.Material }
  >();
  cell.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    const srcMat = node.material as T.Material;
    let group = grouped.get(srcMat);
    if (!group) {
      const tint = srcMat.name === 'Jade';
      const mat = tint ? new T.MeshBasicMaterial({ toneMapped: false }) : srcMat;
      group = { parts: [], tint, mat };
      grouped.set(srcMat, group);
    }
    group.parts.push(node.geometry.clone().applyMatrix4(node.matrixWorld));
  });
  for (const { parts, tint, mat } of grouped.values()) {
    const geom = parts.length === 1 ? parts[0] : (mergeGeometries(parts, false) ?? parts[0]);
    if (parts.length > 1 && geom !== parts[0]) parts.forEach((g) => g.dispose());
    const batch = new T.InstancedMesh(geom, mat, capacity);
    batch.frustumCulled = false;
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    if (tint) {
      batch.setColorAt(0, colors[0]);
      batch.instanceColor!.setUsage(T.DynamicDrawUsage);
    }
    batch.count = 0;
    parent.add(batch);
    layers.push({ batch, tint });
  }
  const pose = new T.Matrix4(),
    size = new T.Vector3();
  return ({ state, serverNow, reduced }) => {
    const age = serverNow - state.phaseStartedAt;
    traps.forEach((update) => update(age));
    const bay = batteryDock(age),
      x = bay.x - 6;
    dock(x, 3.25, 3, 1.5);
    fill(x, 3.25, 3, 1.5);
    const width = (bay.remainingMs / 12000) * 2.8;
    bar(x - 1.4 + width / 2, 2.66, width, 0.048, 0.07);
    future.visible = bay.remainingMs <= 2500;
    if (future.visible) next(bay.nextX - 6, 3.25, 3, 1.5);
    let n = 0;
    for (const b of state.batteries) {
      if (!b.active) continue;
      const scale = b.value === 2 ? 1.18 : 1;
      pose.makeRotationX(-0.49).scale(size.setScalar(scale));
      pose.setPosition(
        b.x - 6,
        0.155 + (reduced ? 0 : 0.055 * Math.sin(age / 230 + b.id)),
        b.y - 3.83,
      );
      for (const { batch, tint } of layers) {
        batch.setMatrixAt(n, pose);
        if (tint) batch.setColorAt(n, colors[b.value - 1]);
      }
      n++;
    }
    for (const { batch } of layers) {
      batch.count = n;
      if (n > 0) {
        batch.instanceMatrix.clearUpdateRanges();
        batch.instanceMatrix.addUpdateRange(0, n * 16);
        batch.instanceMatrix.needsUpdate = true;
        if (batch.instanceColor) {
          batch.instanceColor.clearUpdateRanges();
          batch.instanceColor.addUpdateRange(0, n * 3);
          batch.instanceColor.needsUpdate = true;
        }
      }
    }
  };
}
export function ballot(scene: T.Scene) {
  const group = new T.Group();
  scene.add(group);
  const icon = badges(group, ['A', 'B'], 2.1);
  const pads = [0xbaff57, 0xbb8cff].map((color, i) => {
    const x = i ? 3.15 : -3.15;
    const pad = paint(group, color, 0.26)(x, -0.3, 4.7, 5.4, 0.09);
    const edge = outline(group, color);
    edge(x, -0.3, 4.7, 5.4);
    const glow = lamp(group, color, x, -0.3, 16);
    glow.position.y = 1.85;
    const letter = icon(x, 0.114, -0.18, 0xffffff);
    letter(i);
    const highlight = paint(group, color, 0.1);
    return { pad, glow, highlight, x };
  });
  return ({ state, playerId, serverNow, reduced }: Live) => {
    group.visible = state.phase === 'vote' || state.phase === 'reveal';
    if (!group.visible) return;
    const me = state.players.find((p) => p.id === playerId && p.playing && p.alive && p.eligible);
    const reveal = state.phase === 'reveal';
    const choice = reveal ? state.vote?.selected : me ? voteZone(me) : null;
    const pulse = reduced ? 0 : Math.sin((serverNow - state.phaseStartedAt) * 0.006);
    pads.forEach(({ pad, glow, highlight, x }, i) => {
      const selected = choice === i;
      pad.material.opacity = selected ? 0.48 + 0.04 * pulse : reveal ? 0.07 : 0.24;
      glow.intensity = selected ? 24 + 3 * pulse : reveal ? 0 : 7;
      const line = highlight(x, -0.3, 4.82, 5.52, 0.08);
      line.material.opacity = selected ? 0.28 : 0.075;
    });
  };
}
export function buildWorld(kind: GameKind, source: T.Group) {
  const world = new T.Group();
  if (kind !== 'push' && kind !== 'bomb' && !isArcade(kind)) decorateFloor(kind, source);
  const [sunColor, rimColor, sky] = {
    tiles: [0xffe2ba, 0x80edff, 0xfffaff],
    batteries: [0xffdfad, 0x46ffe1, 0xa3fff1],
    doors: [0xffda93, 0x939aff, 0xffdeb5],
    zone: [0xc8e7ff, 0xff84cf, 0xb8beff],
    push: [0xffe4bb, 0x9ddcff, 0xc7b9ff],
    bomb: [0xffdec6, 0xff637d, 0xb8ceff],
    laser: [0xffdcff, 0x42dfff, 0xb293ff],
    racing: [0xffd192, 0xff5437, 0xf49c77],
    coins: [0xffe8a8, 0x69ffdb, 0x9cffef],
    ice: [0xe0fbff, 0x69beff, 0xacfbff],
    meteors: [0xffcca1, 0xff6448, 0xffaddf],
  }[kind];
  const sun = new T.DirectionalLight(sunColor, 2.25),
    rim = new T.DirectionalLight(rimColor, 2);
  sun.position.set(-5, 9, 4);
  rim.position.set(2, 3, -6);
  world.add(sun, rim, new T.HemisphereLight(sky, 0xa581ff, 0.75));
  let update: Update;
  const gameplay = new T.Group();
  gameplay.name = 'Gameplay';
  world.add(gameplay);
  if (isArcade(kind)) {
    const draw = arcadeArena(world, gameplay, kind);
    update = ({state,serverNow,reduced}) => {
      gameplay.visible = state.phase === 'playing';
      if (gameplay.visible) draw({ ...state, rule: state.vote?.selected ?? 0 },
        Math.max(0, serverNow - state.phaseStartedAt),reduced);
    };
  } else if (kind === 'bomb') {
    update = bombArena(world);
  } else if (kind === 'push') {
    const draw = pushArena(world);
    update = ({ state, serverNow }) => {
      if (state.phase !== 'roundResults')
        draw(gameplay.visible, serverNow - state.phaseStartedAt, state.vote?.selected === 1);
    };
  } else if (kind === 'tiles') {
    const reactor = buildReactor(world, source);
    const intact = Array.from({ length: CONFIG.cols * CONFIG.rows }, (_, i) => ({
      x: i % CONFIG.cols,
      y: Math.floor(i / CONFIG.cols),
      fallsAt: Infinity,
    }));
    update = (f) =>
      reactor.draw(f.serverNow, f.reduced, f.state.tiles.length ? f.state.tiles : intact);
  } else {
    if (kind === 'batteries') {
      const cell = source.getObjectByName('PowerCell');
      if (!cell) throw Error('PowerCell missing');
      update = foundry(gameplay, cell.removeFromParent());
    } else update = kind === 'doors' ? temple(gameplay) : garden(gameplay);
    batchScenery(world, source);
  }
  return {
    world,
    update(frame: Live) {
      gameplay.visible = frame.state.phase === 'playing' || frame.state.phase === 'roundResults';
      if (kind === 'push' || kind === 'bomb' || kind === 'tiles' || gameplay.visible) update(frame);
    },
  };
}
