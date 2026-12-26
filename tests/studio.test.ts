import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { unpack } from '../apps/web/src/lib/models';
import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HELMET_SKINS, isHelmet, SKINS } from '../packages/shared/src/index';
import { Group } from 'three';
import { helmetLook } from '../apps/web/src/components/helmetLooks';
import { detachPedestal, podiumOrder } from '../apps/web/src/components/podium';

it('centers joint champions and preserves competitive ranks', () => {
  const players = [5, 2, 9, 7, 9, 1].map((score, id) => ({ score, id }));
  const lineup = podiumOrder(players);
  expect(lineup.map((p) => p.rank)).toEqual([5, 3, 1, 1, 4, 6]);
  expect(lineup.slice(2, 4).map((p) => p.id)).toEqual([2, 4]);
  expect(podiumOrder(players.slice(0, 3)).map((p) => p.rank)).toEqual([2, 1, 3]);
  expect(podiumOrder(players.slice(0, 1))[0].rank).toBe(1);
});

it.each([
  ['home', ['Deck0', 'Deck1', 'Deck2', 'Orbit']],
  ['wardrobe', ['Turntable', 'Caliper']],
  ['lobby', Array.from({ length: 6 }, (_, i) => 'Seat' + i)],
  ['podium', ['Column']],
  ['looks', SKINS.filter((s) => s !== 'classic' && !isHelmet(s))],
] as const)('loads the Blender nodes for %s', async (stage, names) => {
  const data = await readFile('apps/web/public/models/' + stage + '.glb.gz');
  const gltf = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(await unpack(Uint8Array.from(data).buffer), '');
  for (const name of names) expect(gltf.scene.getObjectByName(name)).toBeDefined();
  if (stage === 'podium') {
    const scene = gltf.scene;
    const template = detachPedestal(scene);
    expect(scene.getObjectByName('Column')).toBeUndefined();
    expect(scene.children.length).toBeGreaterThan(0);
    const stands = Array.from({ length: 6 }, () => template.clone());
    scene.add(...stands);
    for (const count of [2, 3, 4, 5, 6, 2]) {
      const lineup = podiumOrder([9, 7, 5, 5, 3, 1].slice(0, count).map((score) => ({ score })));
      if (count === 4) expect(lineup.map((p) => p.rank)).toEqual([3, 1, 2, 3]);
      stands.forEach((stand, i) => (stand.visible = !!lineup[i]));
      let columns = 0;
      scene.traverseVisible((node) => {
        if (node.name === 'Column') columns++;
      });
      expect(columns).toBe(count);
    }
  }
  if (stage === 'home' || stage === 'wardrobe') expect(gltf.animations[0].duration).toBeCloseTo(4);
});

it.each(HELMET_SKINS)('%s shares a single low-poly helmet mesh across players', (skin) => {
  const source = new Group();
  const a = helmetLook(source, skin);
  const b = helmetLook(source, skin);
  expect(a).not.toBe(b);
  expect(a.geometry).toBe(b.geometry);
  expect(a.material).toBe(b.material);
  expect(a.geometry.groups).toHaveLength(0);
  expect(a.geometry.attributes.position.count / 3).toBeLessThan(750);
  a.geometry.computeBoundingBox();
  expect(a.geometry.boundingBox!.max.y).toBeGreaterThan(0.4);
  expect(a.geometry.boundingBox!.max.y).toBeLessThan(0.85);
});
