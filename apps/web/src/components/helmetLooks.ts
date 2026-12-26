import * as T from 'three';
import type { HelmetSkin } from '@chaos/shared';

// Build once per set of models. All pieces share one draw and no texture maps.
const templates = new WeakMap<T.Group, Map<HelmetSkin, T.Mesh>>();
export function helmetLook(source: T.Group, skin: HelmetSkin) {
  let looks = templates.get(source);
  if (!looks) templates.set(source, (looks = new Map()));
  let mesh = looks.get(skin);
  if (!mesh) looks.set(skin, (mesh = buildHelmet(skin)));
  return mesh.clone();
}

function buildHelmet(skin: HelmetSkin) {
  const vertices: number[] = [],
    normals: number[] = [],
    colors: number[] = [];
  function part(geo: T.BufferGeometry, color: number, x: number, y: number, z: number, roll = 0) {
    const shape = geo.index ? geo.toNonIndexed() : geo;
    shape.rotateZ(roll).translate(x, y, z);
    const tint = new T.Color(color);
    const { position, normal } = shape.attributes;
    for (let i = 0; i < position.count; i++) {
      vertices.push(position.getX(i), position.getY(i), position.getZ(i));
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  function gem(color: number, x: number, y: number, z: number, w: number, h: number, tilt = 0) {
    part(new T.OctahedronGeometry(1).scale(w, h, w), color, x, y, z, tilt);
  }
  if (skin === 'orbit') {
    part(new T.SphereGeometry(0.185, 12, 7), 0x624aea, 0, 0.505, 0);
    part(new T.TorusGeometry(0.31, 0.032, 5, 22).rotateX(1.35), 0xffbd36, 0, 0.5, 0, 0.28);
    part(new T.IcosahedronGeometry(0.075), 0x5affff, 0.34, 0.6, 0);
  }
  for (const side of [-1, 1]) {
    if (skin === 'orbit') {
      part(
        new T.CylinderGeometry(0.17, 0.17, 0.11, 10).rotateZ(Math.PI / 2),
        0x5235c5,
        side * 0.49,
        0.04,
        0,
      );
      part(
        new T.CylinderGeometry(0.115, 0.115, 0.055, 10).rotateZ(Math.PI / 2),
        0x45efff,
        side * 0.56,
        0.04,
        0,
      );
    } else if (skin === 'ember') {
      gem(0xf3381a, 0.37 * side, 0.35, 0, 0.155, 0.37, -side * 0.61);
      gem(0xff8833, 0.23 * side, 0.37, 0.17, 0.13, 0.25, -side * 0.45);
      gem(0xffc02d, 0.47 * side, 0.15, 0.15, 0.117, 0.24, -side * 1.05);
    } else if (skin === 'frost') {
      gem(0x25aaff, side * 0.34, 0.35, 0.06, 0.14, 0.3, -side * 0.56);
      gem(0x7dfcff, side * 0.18, 0.42, 0.18, 0.125, 0.28, -side * 0.27);
      gem(0x58caff, side * 0.48, 0.08, 0, 0.12, 0.22, -side * 0.22);
    } else {
      const bolt = new T.Shape();
      bolt.moveTo(0.43, 0.22);
      bolt.lineTo(0.76, 0.51);
      bolt.lineTo(0.6, 0.17);
      bolt.lineTo(0.73, 0.2);
      bolt.lineTo(0.45, -0.14);
      bolt.lineTo(0.53, 0.09);
      bolt.lineTo(0.42, 0.06);
      bolt.closePath();
      // Rotate the left piece to mirror the outline and retain face winding.
      part(
        new T.ExtrudeGeometry(bolt, { depth: 0.095, bevelEnabled: false }).rotateY(
          side === 1 ? 0 : Math.PI,
        ),
        0xffcf19,
        0,
        0,
        side === 1 ? 0.06 : 0.155,
      );
      gem(0x6942e5, 0.46 * side, 0.15, 0.22, 0.09, 0.15);
    }
  }
  if (skin === 'ember') {
    gem(0xff4924, 0, 0.49, 0.12, 0.165, 0.32);
    gem(0xffdb40, 0, 0.37, 0.3, 0.11, 0.2);
  }
  if (skin === 'frost') gem(0xd3ffff, 0, 0.5, 0.18, 0.14, 0.31);
  if (skin === 'volt') {
    part(new T.BoxGeometry(0.66, 0.095, 0.08), 0x6030c7, 0, 0.315, 0.29);
    gem(0xffe83b, 0, 0.35, 0.35, 0.125, 0.2);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const mesh = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.12, roughness: 0.33 }),
  );
  mesh.name = skin;
  return mesh;
}
