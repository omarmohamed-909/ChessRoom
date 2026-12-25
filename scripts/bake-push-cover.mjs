// Stage the existing Bolt model on the same procedural platform as live play.
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import sharp from 'sharp';

const bombCover = process.argv.includes('--bomb');
const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
    import * as T from 'three';
    import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
    import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
    import { pushArena } from './apps/web/src/components/pushArena.ts';
    import { bombArena, bombProp } from './apps/web/src/components/bombArena.ts';
    const rush = ${bombCover};
    window.renderCover = async () => {
      const scene=new T.Scene(),world=new T.Group();
      scene.add(world);
      if (rush) bombArena(world);
      else pushArena(world,-2.25)(true,0,false);
      const gl=new T.WebGLRenderer({antialias:true});
      gl.setSize(1600,1000);
      gl.toneMapping=T.ACESFilmicToneMapping;
      const cam=new T.OrthographicCamera(-4.45,4.45,2.78,-2.78,0.1,40);
      cam.position.set(0,7.4,10);
      cam.lookAt(0,0.29,0);
      const key=new T.DirectionalLight(0xffebd0,3);
      key.position.set(4,6,3);
      const rim=new T.DirectionalLight(0x6df7ff,4);
      rim.position.set(-4,3,-4);
      scene.add(key,rim,new T.HemisphereLight(0xffefff,0xbc90f1,1.6));
      const {scene:bolt}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/bolt.glb');
      for (const sign of [-1,1]){
        const actor=bolt.clone();
        const color=rush?(sign<0?0xff8036:0x6fe8ff):sign<0?0x91ff2c:0xff562b;
        actor.traverse(m=>{
          if(!m.isMesh || !['Mandarin enamel','Mango trim','Porcelain'].includes(m.material.name))return;
          m.material=m.material.clone();
          m.material.color.setHex(color);
        });
        actor.position.set(sign*1.26,sign>0?0.52:0,0.85);
        actor.rotation.set(-0.07,-sign*0.88,sign>0?-0.48:-0.28);
        actor.scale.setScalar(1.43);
        const shade=new T.Mesh(new T.CircleGeometry(0.69,48),new T.MeshBasicMaterial({color:0x171732,transparent:true,opacity:0.64}));
        shade.rotation.x=-Math.PI/2;
        shade.position.set(sign*1.26,0.02,0.93);
        const ring=new T.Mesh(new T.RingGeometry(0.64,0.72,48),new T.MeshBasicMaterial({color,toneMapped:false}));
        ring.rotation.x=-Math.PI/2;
        ring.position.set(sign*1.26,0.03,0.93);
        if (rush) {
          actor.position.set(sign*2.14,sign>0?0.46:0,0.84);
          actor.rotation.set(-0.12,sign<0?0.45:0.85,sign<0?-0.21:-0.45);
          shade.position.x=ring.position.x=actor.position.x;
          actor.scale.setScalar(1.74);
        }
        scene.add(actor,shade,ring);
      }
      if(rush){
        const {bomb}=bombProp();
        bomb.position.set(-0.11,1.46,0.67);
        bomb.scale.setScalar(2.58);
        bomb.rotation.z=-0.62;
        scene.add(bomb);
      }
      for(let i=0;i<18;i++){
        const a=i*2.4;
        const shard=new T.Mesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({color:i%2?0xffe986:0xffffff,toneMapped:false}));
        shard.scale.set(0.054,0.12+0.04*(i%4),0.05);
        shard.position.set(0.48*Math.cos(a),1.22+1.1*Math.sin(a),1.27);
        if(rush) shard.position.set(1.52*Math.cos(a),1.55+1.56*Math.sin(a),0.8);
        shard.rotation.z=a-Math.PI/2;
        scene.add(shard);
      }
      gl.render(scene,cam);
      return gl.domElement.toDataURL().split(',')[1];
    };
  `,
  },
  write: false,
  bundle: true,
  platform: 'browser',
});
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  const glb = gunzipSync(await readFile('apps/web/public/models/bolt.glb.gz'));
  await page.route('**/*', (r) =>
    r.request().url().endsWith('/bolt.glb')
      ? r.fulfill({ body: glb, contentType: 'model/gltf-binary' })
      : r.fulfill({ body: '<!doctype html>', contentType: 'text/html' }),
  );
  await page.goto('http://localhost/');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const pixels = await page.evaluate(() => window.renderCover());
  console.log(
    await sharp(Buffer.from(pixels, 'base64'))
      .resize(640, 400)
      .webp({ quality: 90 })
      .toFile(bombCover ? 'art/previews/card-bomb.webp' : 'art/previews/card-push.webp'),
  );
} finally {
  await browser.close();
}
