import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { unpack } from '../apps/web/src/lib/models';
import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SKINS } from '../packages/shared/src/index';
import { podiumOrder } from '../apps/web/src/components/podium';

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
  ['podium', ['Podium']],
  ['looks', SKINS.filter((s) => s !== 'classic')],
] as const)('loads the Blender nodes for %s', async (stage, names) => {
  const data = await readFile('apps/web/public/models/' + stage + '.glb.gz');
  const gltf = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(await unpack(Uint8Array.from(data).buffer), '');
  for (const name of names) expect(gltf.scene.getObjectByName(name)).toBeDefined();
  if (stage === 'home' || stage === 'wardrobe') expect(gltf.animations[0].duration).toBeCloseTo(4);
});
