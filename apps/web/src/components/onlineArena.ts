import { characterRig } from './characterRig';
import { trailColors } from './characters';
import { arenaRatio, frameBudget, frameGate, preferLite, softwareRendering, type Graphics } from './renderQuality';
import * as T from 'three';
import { loadModel, takeArena } from '../lib/models';
import { type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import {
  COLORS,
  CONFIG,
  pushRadius,
  trailFor,
  type Point,
  type Snapshot,
  type GameKind,
  type PublicPlayer,
} from '@chaos/shared';
import { ballot, buildWorld } from './arenaWorlds';
import { expression, particles } from './arenaEffects';
import { FALL_MS, pushFall } from './pushPlayback';
import { blastFlight } from './bombEffects';

type Frame = {
  state: Snapshot;
  playerId: string;
  predicted: Point;
  dashing: boolean;
  serverNow: number;
  delta: number;
  reduced: boolean;
  replay?: boolean;
  motionEnabled?: boolean;
  graphics: Graphics;
  labels: Map<string, HTMLSpanElement>;
};

// Door starts and resets can place several seats at the same coordinates.
// Only fan out the avatars at the starting line, leaving the server positions untouched.
export function startOffset(p: PublicPlayer, players: PublicPlayer[]) {
  if (p.y !== 6.8) return 0;
  const stack = players.filter(
    (other) => other.playing && other.alive && other.y === p.y && other.x === p.x,
  );
  return (stack.findIndex((other) => other.id === p.id) - (stack.length - 1) / 2) * 0.98;
}

// Hundredths of a percent of the board. A little extra clearance on release
// keeps crowded tags from bouncing as two runners travel side by side.
type Tag = { x: number; y: number };
export function botLabelY(x: number, y: number, placed: Tag[], lifted: boolean) {
  let top = y;
  for (let row = 0; row < 2; row++) {
    let next = top;
    for (const tag of placed) {
      if (Math.abs(x - tag.x) < (lifted ? 1380 : 1210) &&
          Math.abs(top - tag.y) < (lifted && top === y ? 540 : 485)) {
        next = Math.min(next, tag.y - 560);
      }
    }
    if (next === top || next < 310 || y - next > 1450) break;
    top = next;
  }
  return top;
}

// Each seat has independent animation state. The geometry and shaders are shared.
function crew(scene: T.Scene, bolt: GLTF, looks?: GLTF) {
  const fx = particles(scene);
  const joints: T.Mesh[] = [];
  bolt.scene.traverse((n) => {
    if (n instanceof T.Mesh) joints.push(n);
  });
  const batches = joints.map((part) => {
    if (!(part.material instanceof T.MeshStandardMaterial)) throw Error('Invalid Bolt material');
    const finish = part.material.name;
    const paint = ['Mandarin enamel', 'Mango trim', 'Porcelain'].includes(finish);
    const mat = paint ? part.material.clone() : part.material;
    if (paint) mat.color.set(0xffffff);
    const mesh = new T.InstancedMesh(part.geometry, mat, CONFIG.maxPlayers);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const colors = paint
      ? COLORS.map((color) => {
          const shade = new T.Color(color);
          if (finish === 'Porcelain') shade.lerp(new T.Color(0xffffff), 0.38);
          if (finish === 'Mango trim') shade.multiplyScalar(0.56);
          return shade;
        })
      : undefined;
    scene.add(mesh);
    return { mesh, colors };
  });
  const ringGeo = new T.RingGeometry(0.365, 0.438, 36);
  const shadowGeo = new T.CircleGeometry(0.37, 32);
  const shadowMat = new T.MeshBasicMaterial({
    color: 0x090720,
    opacity: 0.43,
    transparent: true,
    depthWrite: false,
  });
  const seats = COLORS.map((color) => {
    const model = bolt.scene.clone();
    const rig = looks && characterRig(looks.scene);
    const kit = rig?.group;
    const helmet = model.getObjectByName('Helmet')!;
    const face = new T.Group(),
      surprise = expression('fall'),
      boost = expression('dash');
    face.matrixAutoUpdate = false;
    face.add(surprise, boost);
    scene.add(face);
    model.scale.setScalar(0.8);
    const parts: T.Mesh[] = [];
    model.traverse((n) => {
      if (n instanceof T.Mesh) parts.push(n);
    });
    const mixer = new T.AnimationMixer(model);
    bolt.animations.forEach((clip) => mixer.clipAction(clip).play());
    const ring = new T.Mesh(
      ringGeo,
      new T.MeshBasicMaterial({ color, toneMapped: false, side: T.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    const shadow = new T.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    scene.add(ring, shadow);
    if (kit) {
      kit.matrixAutoUpdate = false;
      scene.add(kit);
    }
    const hide = () => {
      face.visible = false;
      ring.visible = false;
      shadow.visible = false;
      if (kit) kit.visible = false;
    };
    hide();
    return {
      model,
      parts,
      mixer,
      ring,
      shadow,
      rig,
      kit,
      helmet,
      face,
      surprise,
      boost,
      hide,
      id: '',
      moving: false,
    };
  });
  const load = new T.InstancedMesh(
    new T.SphereGeometry(0.084, 10, 6),
    new T.MeshBasicMaterial({ toneMapped: false }),
    CONFIG.maxPlayers * 3,
  );
  load.frustumCulled = false;
  load.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const loadPose = new T.Matrix4();
  const cellColors = [new T.Color(0xbaff48), new T.Color(0xffb61c)];
  load.setColorAt(0, cellColors[0]);
  load.instanceColor!.setUsage(T.DynamicDrawUsage);
  load.count = 0;
  scene.add(load);
  const anchor = new T.Vector3();
  type Label = Tag & { node: HTMLSpanElement; sx: number; sy: number; lifted: boolean };
  const positions = new WeakMap<HTMLSpanElement, Label>();
  const placed: Tag[] = [];
  const pending: Label[] = [];
  function place(tag: Label, bot: boolean) {
    const { node, sx, sy } = tag;
    const y = bot ? botLabelY(sx, sy, placed, tag.lifted) : sy;
    if (sx !== tag.x) node.style.setProperty('--sx', sx / 100 + '%');
    if (y !== tag.y) node.style.setProperty('--sy', y / 100 + '%');
    tag.x = sx;
    tag.y = y;
    tag.lifted = y !== sy;
    placed.push(tag);
  }
  let phase = '';
  return (frame: Frame, camera: T.Camera) => {
    const { state, serverNow, delta, playerId, dashing, labels, predicted, reduced } = frame;
    load.count = 0;
    placed.length = pending.length = 0;
    const key = state.matchId + ':' + state.round + ':' + state.phase;
    camera.position.x = fx.draw(state, serverNow, playerId, reduced);
    camera.updateMatrixWorld();
    // Pack only visible parts. Moving unused seats offscreen still ran every vertex shader.
    for (const { mesh } of batches) mesh.count = 0;
    for (const [slot, seat] of seats.entries()) {
      const p = state.players.find((candidate) => candidate.playing && candidate.color === slot);
      const age = p?.eliminatedAt == null ? Infinity : Math.max(0, serverNow - p.eliminatedAt);
      const tumble = !p || p.alive || !frame.motionEnabled ? null :
        state.game === 'push' && p.push && age < FALL_MS ? pushFall(p, age) :
        blastFlight(p, state.bomb, serverNow);
      if (!p || (!p.alive && !tumble && (reduced || state.game === 'zone' || state.game === 'bomb' || age >= 400))) {
        seat.hide();
        seat.id = '';
        continue;
      }
      const { model, parts, mixer, ring, shadow } = seat;
      const local = p.id === playerId;
      const dash = p.alive && (local ? dashing : serverNow < p.dashUntil);
      const target = tumble ?? (local && p.alive ? predicted : p);
      const offset = state.game === 'doors' ? startOffset(p, state.players) : 0;
      const x = target.x - CONFIG.cols / 2 + offset,
        z = target.y - CONFIG.rows / 2;
      const distance = Math.hypot(x - model.position.x, z - model.position.z);
      const snap = key !== phase || seat.id !== p.id || distance > 2;
      const factor = local || snap || !p.alive || frame.replay ? 1 : 1 - Math.exp(-delta / 65);
      seat.id = p.id;
      model.position.x += (x - model.position.x) * factor;
      model.position.z += (z - model.position.z) * factor;
      const moving = !reduced && !snap && (distance > 0.004 || dash);
      if (moving) mixer.update((Math.min(delta, 80) / 1000) * (dash ? 1.8 : 1));
      else if (snap || seat.moving) mixer.setTime(0);
      seat.moving = moving;
      const fall = p.alive ? 0 : Math.max(0, age - 120) / 280;
      model.position.y = tumble ? tumble.height : !p.alive ? 0.16 - 8 * fall * fall : dash && !reduced ? 0.23 : 0;
      model.rotation.set(
        tumble ? tumble.spin * 0.54 : dash && !reduced ? 0.36 : -0.12,
        !p.alive && !tumble ? 0 : Math.atan2(p.faceX, p.faceY),
        tumble ? tumble.spin : fall * 1.8,
        'YXZ',
      );
      model.updateMatrixWorld(true);
      const creature = seat.rig?.pose(p.skin, COLORS[slot], serverNow / 1000 + slot, moving, reduced, 0,
        !p.alive ? 'surprise' : dash ? 'dash' : 'idle');
      seat.face.visible = !creature && (dash || !p.alive);
      seat.boost.visible = dash;
      seat.surprise.visible = !p.alive;
      seat.face.matrix.copy(seat.helmet.matrixWorld);
      seat.face.matrixWorldNeedsUpdate = true;
      const trail = dash ? trailFor(p.flair) : 'classic';
      if (dash && !reduced) {
        const predictedDash = local && serverNow >= p.dashUntil;
        fx.trail(model.position, serverNow, slot, trail, predictedDash ? p.faceX : p.dashX, predictedDash ? p.faceY : p.dashY);
      }
      if (seat.kit) {
        seat.kit.visible = true;
        seat.kit.matrix.copy(creature ? model.matrixWorld : seat.helmet.matrixWorld);
        seat.kit.matrixWorldNeedsUpdate = true;
      }
      if (!creature) {
        parts.forEach((part, j) => {
          const fin = seat.kit && p.skin !== 'classic' && part.parent?.name.startsWith('Antenna');
          const replace =
            (seat.face.visible && part.name.startsWith('Eye')) ||
            (!p.alive && part.name.startsWith('Smile'));
          if (fin || replace) return;
          const { mesh, colors } = batches[j];
          if (colors) mesh.setColorAt(mesh.count, colors[slot]);
          mesh.setMatrixAt(mesh.count++, part.matrixWorld);
        });
      }
      ring.visible = p.alive;
      const exposed = state.phase === 'playing' && (
        (state.game === 'zone' && p.outsideZoneSince !== undefined) ||
        (state.game === 'push' && Math.hypot(x,z) > pushRadius(serverNow-state.phaseStartedAt)-0.6)
      );
      ring.material.color.set(exposed ? '#ff354b' : trail === 'classic' ? COLORS[slot] : trailColors[trail][0]);
      shadow.visible = p.alive;
      shadow.position.set(model.position.x, 0.026, model.position.z);
      ring.position.set(model.position.x, 0.035, model.position.z);
      ring.scale.setScalar(exposed ? 1.35 : dash ? 1.22 : 1);
      if (state.game === 'batteries') {
        p.carried.forEach((value, i) => {
          loadPose.makeTranslation(
            model.position.x + (i - (p.carried.length - 1) / 2) * 0.19,
            0.28,
            model.position.z + 0.37,
          );
          load.setMatrixAt(load.count, loadPose);
          load.setColorAt(load.count++, cellColors[value - 1]);
        });
      }
      const label = labels.get(p.id);
      if (!label || !p.alive) continue;
      anchor.copy(model.position);
      anchor.y += 1.66;
      anchor.project(camera);
      // Ignore sub-pixel settling instead of rewriting every name tag on idle frames.
      const sx = Math.round(Math.max(6, Math.min(94, (1 + anchor.x) * 50)) * 100);
      const sy = Math.round(Math.max(5, (1 - anchor.y) * 50 - 1.3) * 100);
      let tag = positions.get(label);
      if (!tag) {
        tag = { node: label, x: NaN, y: NaN, sx, sy, lifted: false };
        positions.set(label, tag);
      }
      tag.sx = sx;
      tag.sy = sy;
      if (p.bot && state.phase === 'playing') pending.push(tag);
      else place(tag, false);
    }
    // Give human labels priority without measuring layout or moving the models.
    for (const tag of pending) place(tag, true);
    if (load.count > 0) {
      load.instanceMatrix.clearUpdateRanges();
      load.instanceMatrix.addUpdateRange(0, load.count * 16);
      load.instanceMatrix.needsUpdate = true;
      if (load.instanceColor) {
        load.instanceColor.clearUpdateRanges();
        load.instanceColor.addUpdateRange(0, load.count * 3);
        load.instanceColor.needsUpdate = true;
      }
    }
    phase = key;
    for (const { mesh } of batches) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };
}

function releaseWorld(root: T.Object3D) {
  const resources = new Set<T.BufferGeometry | T.Material | T.Texture>();
  root.traverse((obj) => {
    if (!(obj instanceof T.Mesh)) return;
    resources.add(obj.geometry);
    for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) {
      resources.add(m);
      if (m.map) resources.add(m.map);
    }
    if (obj instanceof T.InstancedMesh) obj.dispose();
  });
  resources.forEach((r) => r.dispose());
}

export async function onlineArena(
  host: HTMLElement,
  signal: AbortSignal,
  onFailure: (error: unknown) => void,
  submitted: () => void,
) {
  const [bolt, looks] = await Promise.all([
    loadModel('bolt'),
    loadModel('looks').catch(() => undefined),
  ]);
  const worlds = new Map<GameKind, ReturnType<typeof buildWorld>>();
  const requested = new Set<GameKind>();
  if (signal.aborted) return;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-8, 8, 5, -5, 0.1, 100);
  camera.position.set(0, 14, 10);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  scene.fog = new T.Fog(0x090920, 20, 28);
  scene.background = new T.Color(0x090920);
  const drawCrew = crew(scene, bolt, looks);
  const drawVote = ballot(scene);
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const renderer = new T.WebGLRenderer({ antialias: !touch });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const software = softwareRendering(renderer);
  const gate = software || touch ? frameGate(renderer, signal) : undefined;
  const limited = preferLite('auto');
  let lite = limited, budget = frameBudget(), mode: Graphics = 'auto';
  const canvas = renderer.domElement;
  canvas.style.cssText = 'width:100%;height:100%;display:block;pointer-events:none';
  let current: GameKind | undefined;
  const resize = () => {
    const w = host.clientWidth || 960,
      h = host.clientHeight || 600;
    // Frame the 12×8 floor rather than its decorative surround on landscape phones.
    // Keep headroom at the far edge, and extra clearance for the temple symbols.
    const wide = window.matchMedia('(pointer: coarse) and (orientation: landscape) and (max-height: 600px)').matches;
    const doors = current === 'doors';
    const half = wide
      ? Math.max(6.45, ((doors ? 4.48 : 4.02) * w) / h)
      : Math.max(7.9, ((doors ? 5.55 : 4.9) * w) / h);
    const offset = doors ? -0.49 : wide ? -0.43 : 0;
    camera.position.z = 10 + offset;
    camera.lookAt(0, 0, offset);
    camera.updateMatrixWorld();
    const dock = new T.Vector3(3, 0, 3.25);

    camera.right = half;
    camera.left = -half;
    camera.top = (half * h) / w;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    dock.project(camera);
    host.parentElement?.style.setProperty('--bay-y', (1 - dock.y) * 50 + '%');
    host.parentElement?.style.setProperty('--bay-dx', dock.x * 50 + '%');
    const ratio = arenaRatio(w, devicePixelRatio, lite, software);
    if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio))
      renderer.setDrawingBufferSize(w, h, ratio);
    canvas.dataset.quality = lite ? 'lite' : 'full';
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  function hide() {
    canvas.remove();
    delete host.parentElement?.dataset.world;
  }
  signal.addEventListener(
    'abort',
    () => {
      hide();
      observer.disconnect();
      releaseWorld(scene);
      renderer.dispose();
    },
    { once: true },
  );
  const compileScene = new T.Scene();
  compileScene.fog = scene.fog;
  function prepare(kind: GameKind) {
    if (requested.has(kind)) return;
    requested.add(kind);

    takeArena(kind)
      .then(async (asset) => {
        if (signal.aborted) return;
        const entry = buildWorld(kind, asset.scene);
        const gameplay = entry.world.getObjectByName('Gameplay');
        compileScene.add(entry.world);
        entry.world.visible = true;
        if (gameplay) gameplay.visible = true;
        try {
          if (!software && typeof renderer.compileAsync === 'function') {
            await renderer.compileAsync(entry.world, camera, compileScene);
          } else {
            renderer.compile(entry.world, camera, compileScene);
          }
        } catch {
          /* Context loss is handled in render() */
        } finally {
          compileScene.remove(entry.world);
        }
        if (signal.aborted) {
          releaseWorld(entry.world);
          return;
        }
        if (gameplay) gameplay.visible = false;
        entry.world.visible = false;
        scene.add(entry.world);
        worlds.set(kind, entry);
      })
      .catch((error) => {
        if (!signal.aborted) onFailure(error);
      });
  }
  let elapsed = 0;
  return {
    hide,
    prepare,
    get lite() { return lite; },
    render(frame: Frame) {
      const kind = frame.state.game,
        entry = worlds.get(kind);
      if (renderer.getContext().isContextLost()) throw Error('WebGL context lost');
      if (!entry) return false;
      if (mode !== frame.graphics) {
        mode = frame.graphics;
        budget = frameBudget();
      }
      elapsed += frame.delta;
      const samePhase = current === kind && canvas.dataset.phase === frame.state.phase;
      if (samePhase && ((software && elapsed < 80) || ((software || lite) && gate?.busy())))
        return true;
      const adaptive = touch && !software && mode === 'auto' && !limited;
      const nextLite = mode === 'lite' || (mode === 'auto' && limited) ||
        (adaptive && budget.sample(samePhase ? elapsed : 0));
      const changed = nextLite !== lite;
      lite = nextLite;
      frame = { ...frame, delta: elapsed, motionEnabled: !frame.reduced, reduced: frame.reduced || lite };
      elapsed = 0;
      if (lite && (changed || current !== kind)) {
        for (const [id, other] of worlds) {
          if (id === kind || id === frame.state.playlist?.[frame.state.round + 1]) continue;
          other.world.removeFromParent();
          releaseWorld(other.world);
          worlds.delete(id);
          requested.delete(id);
        }
      }
      if (current !== kind) {
        for (const other of worlds.values()) other.world.visible = other === entry;
        current = kind;
        canvas.dataset.arena = kind === 'tiles' ? 'skyfall' : kind;
        resize();
      } else if (changed) resize();
      if (current !== undefined && host.parentElement?.dataset.world !== kind)
        host.parentElement!.dataset.world = kind;
      entry.update(frame);
      drawVote(frame);
      drawCrew(frame, camera);
      renderer.render(scene, camera);
      submitted();
      if (software || lite) gate?.submitted();
      if (!samePhase) canvas.dataset.phase = frame.state.phase;
      if (!canvas.parentNode) {
        host.appendChild(canvas);
      }
      return true;
    },
  };
}
