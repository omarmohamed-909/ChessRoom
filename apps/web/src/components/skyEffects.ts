import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { softwareRendering } from './renderQuality';

// Scene coordinates follow the artwork, including the tighter crop on phones.
export function mountSkyEffects(host: HTMLElement, signal: AbortSignal) {
  const renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  });
  const canvas = renderer.domElement;
  const software = softwareRendering(renderer);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(0, 1487, 1058, 0, 1, 2000);
  camera.position.z = 1000;
  const geometry = new RoundedBoxGeometry(1, 1, 1, 2, 0.09);
  const gold = new T.MeshStandardMaterial({
    color: 0xffaf32,
    metalness: 0.28,
    roughness: 0.26,
    emissive: 0x602307,
  });
  const key = new T.DirectionalLight(0xfff4d5, 3.7);
  key.position.set(3, 5, 2);
  const rim = new T.DirectionalLight(0xff9eff, 3.2);
  rim.position.set(-4, 2, -1);
  scene.add(key, rim, new T.HemisphereLight(0xfffffa, 0xff914a, 1.2));
  const shards = [
    [134, 167, 12],
    [922, 585, 17],
    [706, 242, 9],
    [195, 688, 19],
    [617, 834, 12],
    [46, 584, 7],
  ].map(([x, y, size], i) => {
    const cube = new T.Mesh(geometry, gold);
    cube.scale.setScalar(size);
    scene.add(cube);
    return { cube, x, y: 1058 - y, depth: size / 20, phase: i * 2.37 };
  });
  const sparks = new T.InstancedMesh(
    geometry,
    new T.MeshBasicMaterial({
      color: 0xffce80,
      transparent: true,
      opacity: 0.84,
      blending: T.AdditiveBlending,
    }),
    64,
  );
  sparks.frustumCulled = false;
  const spark = new T.Object3D();
  scene.add(sparks);
  host.append(canvas);
  const resize = () => {
    const width = Math.min(
      software ? 800 : 1640,
      Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 1.5)),
    );
    renderer.setSize(width, Math.round((width * 1058) / 1487), false);
  };
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  resize();
  let visible = false,
    last = 0,
    t = 0;
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  });
  observer.observe(host);
  const target = new T.Vector2(),
    cursor = new T.Vector2();
  window.addEventListener(
    'pointermove',
    (e) => {
      const direction = document.documentElement.dir === 'rtl' ? 1 : -1;
      target.set(direction * (e.clientX / innerWidth - 0.5), e.clientY / innerHeight - 0.5);
    },
    { passive: true, signal },
  );
  renderer.setAnimationLoop((now) => {
    if (
      !visible ||
      document.hidden ||
      now - last < (software ? 80 : 32) ||
      document.querySelector('dialog[open]')
    )
      return;
    const dt = Math.min(0.09, (now - last) / 1000);
    last = now;
    t += dt;
    cursor.lerp(target, 1 - Math.exp(-6 * dt));
    shards.forEach(({ cube, x, y, depth, phase }) => {
      cube.position.set(
        x + 10 * Math.cos(t * 0.8 + phase) + cursor.x * depth * 48,
        y + 18 * Math.sin(t + phase) - cursor.y * depth * 38,
        depth * 100,
      );
      cube.rotation.set(t * 0.66 + phase, phase + t * 0.82, phase + 0.22 * t);
    });
    for (let i = 0; i < sparks.count; i++) {
      const age = (i * 0.618 + t * (0.27 + 0.043 * (i % 7))) % 1;
      const dx = Math.cos(i * 24.5) * 148;
      const dy = 72 + 92 * Math.sin(i * 42);
      spark.position.set(418 + dx * age * 1.9, 306 + (dy * age - 70 * age * age), 50);
      spark.scale.setScalar((1 - age) * 3.2);
      spark.rotation.set(i, age * 3, i + t);
      spark.updateMatrix();
      sparks.setMatrixAt(i, spark.matrix);
    }
    sparks.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
  });
  signal.addEventListener(
    'abort',
    () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      sizes.disconnect();
      geometry.dispose();
      gold.dispose();
      sparks.dispose();
      sparks.material.dispose();
      renderer.dispose();
      canvas.remove();
    },
    { once: true },
  );
}
