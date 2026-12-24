// Headless adapter for the three scalar masks in finish.ptex. Read Material Maker's
// actual node GLSL at bake time, supplying WebGL2 randomness and a fullscreen pass.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

const dir = process.argv[2] ?? '.local-data/visual-tools/mm/material_maker_1_8_windows/nodes';
const graph = JSON.parse(await readFile('art/arena-fx/finish.ptex', 'utf8'));
const code = [],
  globals = [],
  channels = [];
for (const wire of graph.connections.filter((w) => w.to === 'combine_0')) {
  const node = graph.nodes.find((n) => n.name === wire.from);
  const { shader_model: model } = JSON.parse(
    await readFile(dir + '/' + node.type + '.mmg', 'utf8'),
  );
  const params = {
    ...node.parameters,
    seed: node.seed_int,
    uv: 'uv',
    name: node.name,
    name_uv: node.name,
  };
  for (const p of model.parameters) if (p.values) params[p.name] = p.values[params[p.name]].value;
  const expand = (s) =>
    s.replace(/\$\((\w+)\)|\$(\w+)/g, (_, a, b) => {
      const value = params[a ?? b];
      if (value === undefined) throw Error('Unsupported shader parameter ' + (a ?? b));
      return Number.isInteger(value) ? value + '.0' : value;
    });
  globals.push(model.global.join('\n'));
  if (model.instance) globals.push(expand(model.instance.join('\n')));
  code.push(expand(model.code));
  channels[wire.to_port] = expand(model.outputs[wire.from_port].f);
}
const shader = `#version 300 es
precision highp float;
out vec4 outputColor;
float rand(vec2 p) {
  vec3 h=fract(p.xyx*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
vec2 rand2(vec2 p){return vec2(rand(p),rand(p.yx+41.73));}
${globals.join('\n')}
void main(){
  vec2 uv=gl_FragCoord.xy/256.0;
  ${code.join('\n')}
  outputColor=vec4(${channels.join(',')},1.);
}`;
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  const image = await page.evaluate((fragment) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const gl = canvas.getContext('webgl2');
    const program = gl.createProgram();
    for (const [type, src] of [
      [
        gl.VERTEX_SHADER,
        `#version 300 es
      void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}`,
      ],
      [gl.FRAGMENT_SHADER, fragment],
    ]) {
      const stage = gl.createShader(type);
      gl.shaderSource(stage, src);
      gl.compileShader(stage);
      if (!gl.getShaderParameter(stage, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(stage));
      gl.attachShader(program, stage);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return canvas.toDataURL().split(',')[1];
  }, shader);
  const masks = sharp(Buffer.from(image, 'base64'));
  const { channels: stats } = await masks.stats();
  if (stats.slice(0, 3).some((s) => s.stdev < 1)) throw Error('Empty material mask');
  console.log(await masks.removeAlpha().png().toFile('art/arena-fx/finish_albedo.png'));
} finally {
  await browser.close();
}
