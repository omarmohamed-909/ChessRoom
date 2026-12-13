import {loadModel} from '../../lib/models';
import * as T from 'three';
import { buildReactor } from './skyfall';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CONFIG, normalize, advancePosition } from '@chaos/shared';

export const cells = [
  [1.5, 1.5],
  [6, 1.5],
  [10.5, 1.5],
  [10.5, 6.5],
  [6, 6.5],
  [1.5, 6.5],
];
type Report = (value: number) => void;
export function mountArena(
  host: HTMLElement,
  score: Report,
  clock: Report,
  charge: Report,
  onError: () => void,
  onFall?: (fallen: boolean) => void,
) {
  const sky = !!onFall;
  let reactor: ReturnType<typeof buildReactor> | undefined;
  let rule: 0 | 1 = 0,
    fallenAt: number | null = null;
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  host.appendChild(renderer.domElement);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-8, 8, 5, -5, 0.1, 100);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const { cols, rows, dashMs, dashCooldown } = CONFIG;
  const resize = () => {
    const w = host.clientWidth || 1,
      h = host.clientHeight || 1;
    const size = sky ? Math.max(7.95, (4.88 * w) / h) : Math.max(7.1, (4.95 * w) / h);
    camera.right = size;
    camera.left = -size;
    camera.top = (size * h) / w;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
    renderer.setSize(w, h, false);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  scene.add(new T.HemisphereLight(0xfffaff, 0xa581ff, sky ? 0.75 : 1.65));
  if (sky) {
    renderer.toneMapping = T.ACESFilmicToneMapping;
    scene.fog = new T.Fog(0x0b0b2a, 20, 29);
  }
  const sun = new T.DirectionalLight(0xffe2ba, 2.25);
  sun.position.set(-5, 9, 4);
  scene.add(sun);
  const rim = new T.DirectionalLight(0x80edff, 2);
  rim.position.set(2, 3, -6);
  scene.add(rim);
  const ink = 0x25214d,
    white = 0xfff9ea,
    cyan = 0x55fff2;
  const block = new RoundedBoxGeometry(1, 1, 1, 2, 0.16),
    ball = new T.SphereGeometry(1, 20, 14);
  const paints = new Map<number, T.MeshStandardMaterial>();
  function part(
    parent: T.Object3D,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    geo: T.BufferGeometry = block,
  ) {
    if (!paints.has(color))
      paints.set(color, new T.MeshStandardMaterial({ color, roughness: 0.34, metalness: 0.08 }));
    const obj = new T.Mesh(geo, paints.get(color)!);
    obj.position.set(x, y, z);
    obj.scale.set(w, h, d);
    parent.add(obj);
    return obj;
  }
  function group(x: number, y: number, z: number, parent: T.Object3D = scene) {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }
  const shadowMat = new T.MeshBasicMaterial({
    color: 0x160c44,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const disc = new T.CircleGeometry(1, 32);
  function shadow(parent: T.Object3D, r: number) {
    const m = new T.Mesh(disc, shadowMat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.012;
    m.scale.set(r, r * 0.83, 1);
    parent.add(m);
  }
  if (!sky) {
    // Floating chassis and inset luminous belt
    const base = new RoundedBoxGeometry(12.48, 0.85, 8.48, 3, 0.28);
    part(scene, ink, 0, -0.68, 0, 1, 1, 1, base);
    part(scene, cyan, 0, -0.49, 0, 1.002, 0.34, 1.002, base);
    part(scene, 0x604ac2, 0, -0.32, 0, 1.005, 0.59, 1.005, base);
    const tiles = new T.InstancedMesh(
      new RoundedBoxGeometry(0.977, 0.29, 0.977, 2, 0.075),
      new T.MeshStandardMaterial({ roughness: 0.55 }),
      cols * rows,
    );
    for (let i = 0; i < tiles.count; i++) {
      const x = i % cols,
        z = Math.floor(i / cols);
      tiles.setMatrixAt(i, new T.Matrix4().makeTranslation(x - 5.5, -0.145, z - 3.5));
      tiles.setColorAt(i, new T.Color((x + z) % 2 ? 0x7773d4 : 0x8986e3));
    }
    scene.add(tiles);
    for (const sign of [-1, 1]) {
      for (const z of [-3.6, 3.6]) {
        part(scene, 0xff7342, sign * 6.11, -0.32, z, 0.52, 0.86, 1.02);
        part(scene, white, sign * 6.11, 0.12, z, 0.24, 0.045, 0.56);
      }
      for (let i = -2; i <= 2; i++)
        part(scene, cyan, sign * 6.12, 0.002, i * 1.15, 0.09, 0.07, 0.62);
      for (let i = 0; i < 5; i++)
        part(scene, 0xffbc3c, sign * (4 + i * 0.28), -0.48, 4.24, 0.14, 0.38, 0.07).rotation.z =
          -0.4;
    }
    // Low clouds below the platform
    const clouds = new T.InstancedMesh(
      ball,
      new T.MeshStandardMaterial({ color: 0xd0a8ed, roughness: 1 }),
      72,
    );
    for (let i = 0; i < 24; i++) {
      const a = i * 2.4,
        x = Math.sin(a) * (7 + (i % 6)),
        z = Math.cos(a) * 8 - 4;
      for (let j = -1; j <= 1; j++) {
        const r = j === 0 ? 1.32 : 0.89;
        clouds.setMatrixAt(
          i * 3 + j + 1,
          new T.Matrix4().makeScale(r, r * 0.72, r).setPosition(x + j * 1.1, -3 - (i % 3) + r, z),
        );
      }
    }
    scene.add(clouds);
  }
  const robot = group(0, 0, 0),
    body = group(0, 0, 0, robot);
  shadow(robot, 0.41);

  let disposed = false;
  let mixer: T.AnimationMixer | undefined;
  const release = (root: T.Object3D) => {
    const resources = new Set<T.BufferGeometry | T.Material>();
    root.traverse((obj) => {
      if (obj instanceof T.Mesh) {
        resources.add(obj.geometry);
        for (const mat of [obj.material].flat()) resources.add(mat);
      }
      if (obj instanceof T.InstancedMesh) obj.dispose();
    });
    resources.forEach((r) => r.dispose());
  };

  Promise.all([
    loadModel('bolt'),
    sky ? loadModel('skyfall') : null,
  ])
    .then(([{ scene: model, animations }, arena]) => {
      if (disposed) {
        release(model);
        if (arena) release(arena.scene);
        return;
      }
      if (arena) {
        reactor = buildReactor(scene, arena.scene);
        reactor.reset(rule);
        shadowMat.opacity = 0.62;
      }
      body.add(model);
      mixer = new T.AnimationMixer(model);
      for (const clip of animations) mixer.clipAction(clip).play();
      mixer.setTime(0);
      host.dataset.model = 'bolt';
    })
    .catch((error) => {
      if (!disposed) {
        console.error(error);
        onError();
      }
    });
  const batteries = sky
    ? []
    : cells.map(([x, z]) => {
        const root = group(x - 6, 0, z - 4),
          cell = group(0, 0.6, 0, root);
        shadow(root, 0.3);
        part(cell, 0xffaa0b, 0, 0, 0, 0.46, 0.68, 0.38);
        for (const side of [-1, 1]) part(cell, ink, 0, side * 0.31, 0, 0.49, 0.112, 0.42);
        part(cell, white, 0, 0.4, 0, 0.22, 0.09, 0.2);
        for (const side of [-1, 1])
          part(cell, white, side * 0.035, side * 0.07, 0.2, 0.105, 0.19, 0.04).rotation.z = -0.57;
        part(cell, white, 0, 0, 0.2, 0.19, 0.058, 0.04);
        return { root, cell };
      });
  const trail = Array.from({ length: 12 }, (_, i) =>
    part(scene, i % 2 ? cyan : white, 0, -9, 0, 0.06, 0.06, 0.06, ball),
  );
  const keys = new Set<string>();
  let stick = { x: 0, y: 0 };
  const move = (x: number, y: number) => {
    stick = { x, y };
  };
  let pos = { x: 6, y: 4 },
    heading = { x: 0, y: 1 },
    elapsed = 0,
    started = false,
    total = 0,
    boost = 0,
    cool = 0,
    running = false;
  function clear() {
    keys.clear();
    move(0, 0);
  }
  function reset(nextRule = rule) {
    clear();
    rule = nextRule;
    reactor?.reset(rule);
    fallenAt = null;
    onFall?.(false);
    robot.visible = true;
    robot.rotation.set(0, 0, 0);
    pos = { x: 6, y: 4 };
    heading = { x: 0, y: 1 };
    started = false;
    elapsed = total = boost = cool = 0;
    mixer?.setTime(0);
    running = false;
    batteries.forEach(({ root }) => (root.visible = true));
    trail.forEach((p) => (p.position.y = -9));
    score(sky ? cols * rows : 0);
    clock(0);
    charge(0);
  }
  const held = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
  function direction() {
    return normalize(
      stick.x + held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'),
      stick.y + held('KeyS', 'ArrowDown') - held('KeyW', 'ArrowUp'),
    );
  }
  function dash() {
    if (!mixer || fallenAt !== null || cool > 0 || total === cells.length) return;
    const dir = direction(),
      length = Math.hypot(dir.x, dir.y);
    if (length > 0.1) heading = { x: dir.x / length, y: dir.y / length };
    boost = dashMs / 1000;
    cool = dashCooldown / 1000;
    started = true;
    charge(Math.ceil(cool * 10));
  }
  const down = (e: KeyboardEvent) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.code === 'Space') {
      if (e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return;
      e.preventDefault();
      if (!e.repeat) dash();
    } else if (/^(Arrow(Up|Down|Right|Left)|Key[WASD])$/.test(e.code)) {
      e.preventDefault();
      keys.add(e.code);
    }
  };
  const up = (e: KeyboardEvent) => keys.delete(e.code);
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', clear);
  let last = performance.now();
  const visibility = () => {
    last = performance.now();
    clear();
  };
  document.addEventListener('visibilitychange', visibility);
  renderer.setAnimationLoop((now) => {
    const delta = Math.max(0, (now - last) / 1000),
      dt = Math.min(delta, 0.08);
    last = now;
    const t = reduced.matches ? 0 : now / 1000,
      dir = direction(),
      moving = Math.hypot(dir.x, dir.y) > 0.1;
    if (mixer && fallenAt === null && total < cells.length && !document.hidden) {
      if (moving) started = true;
      const burst = boost > 0;
      // Resolve movement between rendered frames so slow GPUs cannot skip a gap.
      let pending = sky ? delta : dt;
      while (started && pending > 0 && fallenAt === null) {
        const step = sky ? Math.min(pending, 1 / CONFIG.tickRate, boost || Infinity) : pending;
        pending -= step;
        elapsed += sky ? step : delta;
        const jump = Math.min(step, boost);
        if (jump) {
          pos = advancePosition(pos, heading, jump, true);
          boost -= jump;
        }
        if (moving && step > jump) {
          const len = Math.hypot(dir.x, dir.y);
          heading = { x: dir.x / len, y: dir.y / len };
          pos = advancePosition(pos, dir, step - jump);
        }
        if (reactor?.step(pos, elapsed * 1000, boost > 0)) {
          fallenAt = now;
          clear();
        }
      }
      if (started) clock(Math.floor(elapsed * 10));
      if (cool > 0) {
        cool = Math.max(0, cool - delta);
        charge(Math.ceil(cool * 10));
      }
      robot.position.set(pos.x - 6, 0, pos.y - 4);
      if (reactor) {
        score(reactor.draw(elapsed * 1000, reduced.matches));
      }
      body.rotation.y = Math.atan2(heading.x, heading.y);

      if (moving || burst) mixer.update(dt * (burst ? 1.8 : 1));
      else if (running) mixer.setTime(0);
      running = moving || !!burst;
      body.position.y = running ? 0 : 0.018 * (1 + Math.sin(t * 3));
      body.rotation.x = burst ? 0.34 : moving ? 0.1 : -0.12;
      if (!reduced.matches) {
        for (let i = trail.length - 1; i > 0; i--) trail[i].position.copy(trail[i - 1].position);
        trail[0].position.set(
          robot.position.x + (Math.random() - 0.5) * 0.4,
          burst ? 0.28 + Math.random() * 0.22 : -9,
          robot.position.z,
        );
      }
      batteries.forEach(({ root, cell }, i) => {
        cell.position.y = 0.64 + Math.sin(t * 3 + i) * 0.083;
        cell.rotation.y = Math.sin(t * 1.8 + i) * 0.48;
        if (root.visible && root.position.distanceTo(robot.position) < 0.58) {
          root.visible = false;
          score(++total);
        }
      });
    }
    if (fallenAt !== null && robot.visible) {
      const age = reduced.matches ? 1 : Math.min(1, (now - fallenAt) / 510);
      reactor?.draw(elapsed * 1000 + Math.min(now - fallenAt, 410), reduced.matches);
      robot.position.y = -8 * age * age;
      robot.rotation.z = age * 1.7;
      if (age === 1) {
        robot.visible = false;
        onFall?.(true);
      }
    }
    const x = reduced.matches ? 0 : robot.position.x * 0.055,
      z = reduced.matches ? 0 : robot.position.z * 0.05;
    camera.position.set(x, 14, 10 + z);
    camera.lookAt(x, 0, z);
    renderer.render(scene, camera);
  });
  return {
    move,
    dash,
    reset,
    dispose() {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', visibility);

      disposed = true;
      delete host.dataset.model;
      mixer?.stopAllAction();
      release(scene);
      if (sky) block.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
