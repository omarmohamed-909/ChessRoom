import { NodeIO, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder as runtime } from 'three/addons/libs/meshopt_decoder.module.js';

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, runtime.ready]);
const folder = new URL('../apps/web/public/models/', import.meta.url);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder,
  'meshopt.decoder': MeshoptDecoder,
});
const loader = new GLTFLoader().setMeshoptDecoder(runtime);
let before = 0,
  after = 0;
const files = (await readdir(folder)).filter((name) => name.endsWith('.glb'));
if (!files.length) throw Error('Export a Blender model first. See docs/ASSETS.md.');
for (const file of files) {
  const path = new URL(file, folder);
  const bytes = await readFile(path);
  const doc = await io.readBinary(bytes);
  if (
    doc
      .getRoot()
      .listExtensionsUsed()
      .some((ext) => ext.extensionName === 'EXT_meshopt_compression')
  )
    continue;
  doc.setLogger(new Logger(Logger.Verbosity.WARN));
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
  const packed = await io.writeBinary(doc);
  const [source, result] = await Promise.all(
    [bytes, packed].map((data) => loader.parseAsync(Uint8Array.from(data).buffer, '')),
  );
  const names = (scene) => {
    const items = [];
    scene.traverse((o) => items.push(o.name));
    return items.sort().join('|');
  };
  if (
    names(source.scene) !== names(result.scene) ||
    source.animations.length !== result.animations.length
  )
    throw Error(file + ' changed scene structure');
  const payload = gzipSync(packed, { level: 9 });
  before += bytes.length;
  after += payload.length;
  console.log(file, bytes.length, packed.length, payload.length);
  const target = new URL(file + '.gz', folder);
  if (process.argv.includes('--check')) {
    if (!payload.equals(await readFile(target))) throw Error(file + '.gz needs repacking');
  } else await writeFile(target, payload);
}
console.log({ before, after });
