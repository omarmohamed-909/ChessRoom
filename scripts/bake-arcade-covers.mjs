// The same Meshopt crew, floor maps and instanced gameplay art as the live arena.
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import sharp from 'sharp';

const bundle = await build({
  write: false,
  bundle: true,
  platform: 'browser',
  stdin: {
    resolveDir: process.cwd(),
    contents: `
  import * as T from 'three';
  import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
  import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
  import {arcadeArena} from './apps/web/src/components/arcadeArena.ts';
  const gl=new T.WebGLRenderer({antialias:true});
  gl.setSize(1280,800);
  gl.toneMapping=T.ACESFilmicToneMapping;
  const crew=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/bolt.glb');
  window.shot=async (kind,time,tint,accent)=>{
    const {scene:bolt}=await crew;
    const scene=new T.Scene(), stage=new T.Group(), objects=new T.Group();
    scene.background=new T.Color(0x10112a);
    scene.add(stage,objects);
    const loaded=new Promise(resolve=>T.DefaultLoadingManager.onLoad=()=>resolve());
    const render=arcadeArena(stage,objects,kind);
    await loaded;
    render({game:kind,players:[],phaseStartedAt:0,rule:1,stormSeed:126},time,false);
    const cam=new T.OrthographicCamera(-4.4,4.4,2.75,-2.75,0.1,45);
    cam.position.set(1.7,8.7,11);
    cam.lookAt(0,0.49,0);
    const key=new T.DirectionalLight(0xfff2df,3.4);
    key.position.set(4,6,3);
    const rim=new T.DirectionalLight(accent,4.3);
    rim.position.set(-4,3,-4);
    scene.add(key,rim,new T.HemisphereLight(0xfef5ff,0xbba3ff,1.45));
    const actor=bolt.clone();
    actor.traverse(m=>{
      if(!m.isMesh || !['Mandarin enamel','Mango trim','Porcelain'].includes(m.material.name)) return;
      m.material=m.material.clone();
      m.material.color.setHex(tint);
    });
    const x=kind==='ice'?0:kind==='racing'?-1.3:kind==='coins'?-0.15:-1.3;
    actor.scale.setScalar(1.96);
    actor.position.set(x,0.19,1.04);
    actor.rotation.set(-0.08,0.55,-0.28);
    scene.add(actor);
    const shade=new T.Mesh(new T.CircleGeometry(0.84,40),new T.MeshBasicMaterial({color:0x151128,transparent:true,opacity:0.51}));
    shade.rotation.x=-Math.PI/2; shade.position.set(x,0.21,1.04); scene.add(shade);
    if(kind==='coins'){
      const coin=new T.Group();
      for(const [r,h,c] of [[0.79,0.19,0xff9300],[0.65,0.22,0xffdc36]]){
        const disk=new T.Mesh(new T.CylinderGeometry(r,r,h,28),new T.MeshStandardMaterial({color:c}));
        disk.rotation.x=Math.PI/2; coin.add(disk);
      }
      coin.add(new T.Mesh(new T.BoxGeometry(0.32,0.76,0.29),new T.MeshStandardMaterial({color:0xee7d00})));
      coin.rotation.set(-0.27,-0.42,0.26); coin.position.set(2.23,1.16,0.06); scene.add(coin);
    }
    for(let i=0;i<15;i++){
      const shard=new T.Mesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({color:i%2?accent:0xfff6b9,toneMapped:false}));
      shard.position.set(x-0.36-i*0.171,0.52+(i%4)*0.19,1.15+Math.sin(i*5)*0.48);
      shard.scale.set(0.13+(i%3)*0.13,0.04,0.07);
      scene.add(shard);
    }
    gl.render(scene,cam);
    return gl.domElement.toDataURL().split(',')[1];
  };
  `,
  },
});
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  const bolt = gunzipSync(await readFile('apps/web/public/models/bolt.glb.gz'));
  await page.route('**/*', async (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path === '/bolt.glb') return r.fulfill({ body: bolt, contentType: 'model/gltf-binary' });
    if (/^\/arena-fx\/[a-z]+\.webp$/.test(path))
      return r.fulfill({
        body: await readFile('apps/web/public' + path),
        contentType: 'image/webp',
      });
    return r.fulfill({ body: '<!doctype html>', contentType: 'text/html' });
  });
  await page.goto('http://localhost/');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  for (const args of [
    ['laser', 3070, 0x72ff29, 0xfc55d8],
    ['racing', 1960, 0xff9022, 0x53e9ff],
    ['coins', 890, 0x44ecca, 0xffdf49],
    ['ice', 7030, 0xff5585, 0x8afcff],
    ['meteors', 2210, 0xffb824, 0xff6145],
  ]) {
    const data = await page.evaluate((a) => window.shot(...a), args);
    const info = await sharp(Buffer.from(data, 'base64'))
      .resize(640, 400)
      .webp({ quality: 87 })
      .toFile('art/previews/card-' + args[0] + '.webp');
    console.log(args[0], info.size);
  }
} finally {
  await browser.close();
}
