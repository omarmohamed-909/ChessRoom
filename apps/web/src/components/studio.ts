import { characterRig } from './characterRig';
import { frameGate, softwareRendering } from './renderQuality';
import * as T from 'three';
import { loadModel } from '../lib/models';
import { COLORS, danceFor, type Skin } from '@chaos/shared';
import { batchScenery } from '../app/playground/skyfall';
import { expression } from './arenaEffects';
import { detachPedestal } from './podium';

export type StageKind = 'home' | 'lobby' | 'wardrobe' | 'podium';
export type Actor = {
  id: string;
  skin: Skin;
  flair?: number;
  color: number;
  ready?: boolean;
  rank?: number;
  celebration?: 'spin' | 'bow' | 'hop';
  connected?: boolean;
};
export type StageInput = { actors: Actor[]; yaw: number; pointer: number; paused: boolean };

function dancer(source: T.Group, looks: T.Group) {
  const model = new T.Group(), robot = source.clone();
  model.add(robot);
  const head = model.getObjectByName('Helmet')!;
  const shoulders = ['L', 'R'].map((side) => model.getObjectByName('Shoulder' + side)!);
  const suit = model.getObjectByName('Suit')!;
  const ears = ['L', 'R'].map((side) => model.getObjectByName('Antenna' + side)!);
  const eyes: T.Mesh[] = [],
    paints: T.MeshStandardMaterial[] = [];
  model.traverse((obj) => {
    if (!(obj instanceof T.Mesh)) return;
    if (obj.name.startsWith('Eye')) eyes.push(obj);
    if (['Mandarin enamel', 'Mango trim'].includes(obj.material.name)) {
      obj.material = obj.material.clone();
      paints.push(obj.material);
    }
  });
  const rig = characterRig(looks);
  const happy = expression('happy');
  head.add(happy);

  const shadow = new T.Mesh(
    new T.CircleGeometry(0.4, 40),
    new T.MeshBasicMaterial({
      color: 0x080319,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.014;
  model.add(shadow);
  let prev = '',
    since = 0,
    moveSince = 0,
    previousMove = '',
    readyAt = -100,
    ready = false;
  return {
    model,
    pose(actor: Actor, t: number, reduced: boolean, kind: StageKind, slot: number) {
      const key = actor.id + actor.skin + actor.color;
      if (key !== prev) {
        prev = key;
        since = t;
        paints.forEach((mat) => {
          mat.color.set(COLORS[actor.color]);
          if (mat.name === 'Mango trim') mat.color.multiplyScalar(0.58);
        });

        ears.forEach((ear) => (ear.visible = actor.skin === 'classic'));
      }
      if (actor.ready && !ready) readyAt = t;
      ready = !!actor.ready;
      const wave = t * 2.6 + slot * 1.38;
      const landing = reduced || kind === 'home' || kind === 'wardrobe'
        ? 1
        : Math.min(1, Math.max(0, (t - since - slot * 0.044) / 0.56));
      const pop = 1 - (1 - landing) ** 3;
      const cheer = kind === 'podium' && actor.rank === 1;
      const dance = cheer || kind === 'wardrobe' || (kind === 'lobby' && ready && actor.connected !== false)
        ? danceFor(actor.flair) : 'auto';
      if (previousMove !== dance) {
        moveSince = t;
        previousMove = dance;
      }
      const performing = dance !== 'auto';
      happy.visible = kind === 'podium' || performing;
      eyes.forEach((eye) => (eye.visible = !happy.visible));
      const hello = kind === 'home' && slot === 0;
      const pulse = reduced ? 0 : Math.sin(wave);
      const time = Math.max(0, t - moveSince);
      const beat = performing ? (reduced ? 0.75 : Math.sin(time * 6.2)) : 0;
      let step = 0, lean = 0, turn = 0, jump = 0, armLift = 0;
      if (dance === 'shuffle') {
        step = turn = 0.19 * beat;
        lean = -0.18 * beat;
        jump = 0.08 * beat ** 2;
        armLift = 1.42;
      } else if (dance === 'twirl') {
        const spin = Math.min(1, (time % 2.5) / 1.2);
        turn = reduced ? 0.4 : 2 * Math.PI * spin * spin * (3 - 2 * spin);
        lean = -0.1;
        jump = 0.19 * Math.sin(Math.PI * spin);
        armLift = 1.57;
      } else if (dance === 'bounce') {
        lean = 0.16 * beat;
        jump = 0.33 * Math.abs(beat);
        armLift = 1.65 + Math.abs(beat);
      } else if (cheer) {
        jump = actor.celebration === 'hop'
          ? 0.31 * Math.max(0, Math.sin(t * 6.6 + slot)) ** 2
          : 0.18 * Math.max(0, Math.sin(t * 4)) ** 2;
      } else if (t - readyAt < 0.53) {
        jump = 0.31 * Math.max(0, Math.sin(((t - readyAt) / 0.53) * Math.PI));
      }
      if (reduced) jump = 0;
      const creature = rig.pose(
        actor.skin, COLORS[actor.color], t + slot, cheer || performing, reduced,
        jump, happy.visible ? 'happy' : 'idle',
      );
      robot.visible = !creature;
      const parent = creature ? model : head;
      if (rig.group.parent !== parent) parent.add(rig.group);
      suit.position.y = jump + 0.019 * (pulse + 1);
      head.rotation.set(
        -0.1 + 0.043 * pulse,
        reduced ? 0 : 0.135 * Math.sin(wave * 0.52),
        0.049 * pulse,
      );
      shoulders.forEach((arm, j) => {
        const side = j ? 1 : -1;
        if (performing) {
          arm.rotation.z = side * armLift + (dance === 'shuffle' ? beat : 0);
          arm.rotation.x = -0.45 + beat * 0.35;
          return;
        }
        arm.rotation.z = side * (cheer
          ? 2.34 + pulse * 0.27
          : hello && j ? 1.87 + 0.42 * pulse : ready ? 0.64 : 0.18 + 0.073 * pulse);
        arm.rotation.x = cheer ? -0.4 : 0.075 * pulse;
      });
      eyes.forEach((eye) => (eye.scale.y = !reduced && (t + slot * 0.52) % 4.3 < 0.096 ? 0.09 : 1));
      shadow.scale.setScalar(1 - jump);
      return { pop, pulse, step, lean, turn, performing };
    },
  };
}

function confetti(scene: T.Scene) {
  const count = 112,
    flakes = new T.InstancedMesh(
      new T.BoxGeometry(0.085, 0.14, 0.018),
      new T.MeshBasicMaterial({ toneMapped: false }),
      count,
    );
  flakes.frustumCulled = false;
  const temp = new T.Object3D();
  for (let i = 0; i < count; i++)
    flakes.setColorAt(i, new T.Color([0xffcf45, 0xff8666, 0xffffff, 0xba91ff, 0xbafa66][i % 5]));
  scene.add(flakes);
  return (t: number) => {
    for (let i = 0; i < count; i++) {
      temp.position.set(
        5.25 * Math.sin(i * 1.76) + 0.26 * Math.cos(t + i),
        5 - ((t * (0.73 + (i % 5) * 0.17) + i * 1.713) % 5.4),
        -1.25 + Math.cos(i * 7) * 0.65,
      );
      temp.rotation.set(t * 3 + i, t + i * 8, t * 1.6 + i);
      temp.updateMatrix();
      flakes.setMatrixAt(i, temp.matrix);
    }
    flakes.instanceMatrix.needsUpdate = true;
  };
}

function medal(scene: T.Scene) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const badge = new T.Mesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({ map, transparent: true, toneMapped: false }),
  );
  badge.visible = false;
  scene.add(badge);
  let shown = 0;
  return (rank: number, x: number, height: number) => {
    if (rank !== shown) {
      ctx.clearRect(0, 0, 128, 128);
      ctx.fillStyle =
        rank === 1 ? '#ffda61' : rank === 2 ? '#d6e8ff' : rank === 3 ? '#ffac71' : '#c6a8ff';
      ctx.beginPath();
      ctx.arc(64, 64, 60, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '900 84px Arial';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#211535';
      ctx.fillText(String(rank), 64, 94);
      map.needsUpdate = true;
      shown = rank;
    }
    badge.visible = height > 0.12;
    badge.position.set(x, height * 0.5, 0.77);
    badge.scale.setScalar(Math.min(0.63, height * 0.78));
  };
}

export async function mountStudio(
  host: HTMLElement,
  kind: StageKind,
  input: () => StageInput,
  signal: AbortSignal,
  fail: () => void,
) {
  const [set, bolt, looks] = await Promise.all([kind, 'bolt', 'looks'].map(loadModel));
  if (signal.aborted) return;
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-4, 4, 2, -2, 0.1, 60);
  const size = {
    home: [5.67, 3.81, 1.09],
    wardrobe: [3.85, 3.27, 1.02],
    lobby: [11.29, 3.25, 1.14],
    podium: [11.5, 4.46, 1.81],
  }[kind];
  const gold = kind === 'podium';
  const turn = kind === 'wardrobe';
  const pillar = gold ? detachPedestal(set.scene) : undefined;
  const moving = set.scene.getObjectByName(turn ? 'Caliper' : 'Orbit')?.removeFromParent();
  const motion = new T.AnimationMixer(scene);
  if (moving) {
    scene.add(moving);
    set.animations.forEach((clip) => motion.clipAction(clip).play());
  }
  batchScenery(scene, set.scene);
  const animateConfetti = gold ? confetti(scene) : undefined;
  const actors = Array.from({ length: turn ? 1 : kind === 'home' ? 3 : 6 }, (_, i) => {
    const puppet = dancer(bolt.scene, looks.scene),
      stand = pillar?.clone();
    if (stand) scene.add(stand);
    scene.add(puppet.model);
    const band = new T.Mesh(
      new T.RingGeometry(0.58, 0.69, 48),
      new T.MeshBasicMaterial({ toneMapped: false }),
    );
    band.rotation.x = -Math.PI / 2;
    if (kind === 'lobby') scene.add(band);
    return { ...puppet, stand, band, mark: stand ? medal(scene) : undefined };
  });
  const key = new T.DirectionalLight(0xfff1dd, 2.42),
    edge = new T.DirectionalLight(gold ? 0xffb343 : 0x76dbff, 3.25);
  key.position.set(-3, 5, 5);
  edge.position.set(3, 2, -3);
  scene.add(new T.HemisphereLight(0xeceaff, 0xb394ff, 1.33), key, edge);
  const fill = new T.PointLight(gold ? 0xff9960 : 0x975bff, 19, 9);
  fill.position.set(-2, 2, -1.5);
  scene.add(fill);
  let lite = document.documentElement.dataset.graphics === 'lite';
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: !lite });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;
  const software = softwareRendering(renderer);
  const gate = software ? frameGate(renderer, signal) : undefined;
  const canvas = renderer.domElement;
  canvas.addEventListener('webglcontextlost', fail, { signal });
  host.append(canvas);
  let dirty = true,
    visible = true,
    elapsed = 0,
    previous = 0,
    old = '',
    still = false;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const resize = () => {
    const w = host.clientWidth || 1,
      h = host.clientHeight || 1;
    const half = Math.max(size[0], (size[1] * w) / h) / 2;
    camera.left = -half;
    camera.right = half;
    camera.top = (half * h) / w;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(
      software
        ? turn
          ? Math.min(1.25, 540 / w)
          : kind === 'lobby'
            ? Math.min(1.5, 780 / w)
            : Math.min(0.75, 480 / w)
        : lite ? Math.min(devicePixelRatio, 1, 720 / w) : Math.min(devicePixelRatio, 1.75, 1440 / w),
    );
    renderer.setSize(w, h, false);
    dirty = true;
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  });
  io.observe(host);
  let angle = 0;
  renderer.setAnimationLoop((now) => {
    const data = input();
    if (
      !visible ||
      document.hidden ||
      data.paused ||
      now - previous < (software ? 100 : lite ? 65 : 32) ||
      gate?.busy()
    )
      return;
    const dt = Math.min(0.06, (now - previous) / 1000);
    previous = now;
    const nextLite = document.documentElement.dataset.graphics === 'lite';
    if (lite !== nextLite) {
      lite = nextLite;
      resize();
    }
    const reduced = lite || media.matches || document.documentElement.dataset.motion === 'reduced';
    if (reduced) {
      const stamp = data.actors.map(a => [a.id, a.skin, a.flair, a.color, a.rank, a.ready, a.connected].join(':')).join('|') + data.yaw;
      if (still && !dirty && stamp === old) return;
      old = stamp;
    }
    still = reduced;
    dirty = false;
    if (!reduced) elapsed += dt;
    const t = reduced ? 0 : elapsed;
    const intro = reduced || kind === 'home' ? 1 : 1 - (1 - Math.min(1, t / 0.85)) ** 3;
    angle = reduced ? data.yaw : T.MathUtils.lerp(angle, data.yaw, 1 - Math.exp(-dt * 12));
    camera.position.set(reduced ? 0 : data.pointer * 0.78, size[2] + 3.8 + (1 - intro) * 1.5, 12);
    camera.lookAt(0, size[2], 0);
    camera.zoom = 0.91 + 0.09 * intro;
    camera.updateProjectionMatrix();
    if (!reduced) motion.update(dt);
    animateConfetti?.(t);
    actors.forEach(({ model, stand, band, pose, mark }, i) => {
      const actor = data.actors[i];
      model.visible = !!actor;
      if (stand) stand.visible = !!actor;
      band.visible = !!actor;
      if (!actor) {
        mark?.(1, 0, 0);
        return;
      }
      const { pop, pulse, step, lean, turn: danceTurn, performing } = pose(actor, t, reduced, kind, i);
      let x = 0,
        y = 0.012,
        z = 0,
        scale = 1,
        yaw = 0;
      if (kind === 'home') {
        x = [0, -1.61, 1.61][i];
        y = i ? 0.32 : 0.108;
        z = i ? -0.46 : 0.38;
        scale = i ? 0.83 : 1.225;
        yaw = -x * 0.15 + 0.065 * pulse;
      } else if (turn) {
        yaw = angle + 0.126 * pulse;
      } else if (kind === 'lobby') {
        // Fill the two centre platforms first, then expand outwards.
        x = (i % 2 ? 1 : -1) * (Math.floor(i / 2) + 0.5) * 1.67;
        y = 0.16;
        scale = actor.connected === false ? 0.66 : 1;
        yaw = -x * 0.043 + 0.05 * pulse;
        band.position.set(x, 0.157, 0);
        band.material.color.set(actor.ready ? '#bfff5a' : COLORS[actor.color]);
      } else if (stand) {
        x = (i - (data.actors.length - 1) / 2) * 1.72;
        const rank = actor.rank ?? 1;
        const height = [1.54, 1.1, 0.86, 0.71, 0.59, 0.48][rank - 1] ?? 0.48;
        y = height * pop + 0.02;
        stand.position.x = x;
        stand.scale.y = Math.max(0.001, y - 0.02);
        mark?.(rank, x, y);
        scale = rank === 1 ? 1.1 : 0.94;
        yaw = -x * 0.05 + 0.082 * pulse;
      }
      model.position.set(x + step, y, z);
      const winner = kind === 'podium' && actor.rank === 1 && !performing;
      const poseTime = Math.min(1, Math.max(0, (t - 0.75 - i * 0.05) / 1.1));
      const flourish = reduced || !winner ? 0 : Math.sin(Math.PI * poseTime) ** 2;
      if (winner && !reduced && actor.celebration === 'spin')
        yaw += Math.PI * 2 * poseTime ** 2 * (3 - 2 * poseTime);
      model.rotation.x = actor.celebration === 'bow' ? 0.54 * flourish : 0;
      model.rotation.z = performing ? lean : actor.celebration === 'hop' ? flourish * pulse * 0.23 : 0;
      model.scale.setScalar(scale * Math.max(0.001, pop));
      model.rotation.y = yaw + danceTurn - (1 - pop) * 1.6;
    });
    renderer.render(scene, camera);
    gate?.submitted();
    host.dataset.rendered = 'true';
  });
  signal.addEventListener(
    'abort',
    () => {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      io.disconnect();
      const assets = new Set<T.BufferGeometry | T.Material | T.Texture>();
      scene.traverse((obj) => {
        if (obj instanceof T.Mesh) {
          assets.add(obj.geometry);
          assets.add(obj.material);
          if (obj.material.map) assets.add(obj.material.map);
        }
        if (obj instanceof T.InstancedMesh) obj.dispose();
      });
      assets.forEach((a) => a.dispose());
      renderer.dispose();
      canvas.remove();
      delete host.dataset.rendered;
    },
    { once: true },
  );
}
