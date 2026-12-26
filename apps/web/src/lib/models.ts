import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Group } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { isArcade, type GameKind } from '@chaos/shared';

// Share bytes across screens, not mutable scenes, materials or AnimationMixers.
const models = new Map<string, Promise<ArrayBuffer>>();
const prepared = new Map<GameKind, ReturnType<typeof loadModel>>();
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

export async function unpack(bytes: ArrayBuffer) {
  if (new Uint8Array(bytes)[0] !== 0x1f) return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}
export async function loadModel(name: string) {
  let data = models.get(name);
  if (!data) {
    data = fetch('/models/' + name + '.glb.gz' + (name === 'looks' ? '?v=crew2' : ''))
      .then(async (response) => {
        if (!response.ok) throw Error(name + ' unavailable');
        return unpack(await response.arrayBuffer());
      })
      .catch((error) => {
        models.delete(name);
        throw error;
      });
    models.set(name, data);
  }
  return loader.parseAsync((await data).slice(0), '');
}
export function warmArena(kind: GameKind) {
  if (!prepared.has(kind)) {
    // Lobby selections can change repeatedly. Keep only the next parsed scene.
    prepared.clear();
    if (kind === 'push' || kind === 'bomb' || isArcade(kind)) return;
    const pending = loadModel(kind === 'tiles' ? 'skyfall' : kind);
    prepared.set(kind, pending);
    pending.catch(() => {
      if (prepared.get(kind) === pending) prepared.delete(kind);
    });
  }
}
export function takeArena(kind: GameKind) {
  if (kind === 'push' || kind === 'bomb' || isArcade(kind)) return Promise.resolve({ scene: new Group() });
  warmArena(kind);
  const asset = prepared.get(kind)!;
  prepared.delete(kind);
  return asset;
}
