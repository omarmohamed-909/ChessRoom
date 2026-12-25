import * as T from 'three';
import { pushRadius } from '@chaos/shared';

const tau = Math.PI * 2;
function painted(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  paint(c.getContext('2d')!);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshBasicMaterial({ map, toneMapped: false });
}

// All markings share a single texture. Scale the whole turntable as the referee closes the ring.
function deck(c: CanvasRenderingContext2D) {
  c.translate(256, 256);
  const fill = c.createRadialGradient(-42, -50, 20, 0, 0, 256);
  fill.addColorStop(0, '#565b96');
  fill.addColorStop(0.7, '#333968');
  fill.addColorStop(1, '#161e43');
  c.fillStyle = fill;
  c.fillRect(-256, -256, 512, 512);
  function circle(r: number, width: number, color: string) {
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  for (const r of [63, 132, 203, 220]) circle(r, 2, '#838cbe66');
  for (let i = 0; i < 48; i++) {
    c.rotate(tau / 48);
    if (i % 4 === 0) {
      c.fillStyle = '#17163355';
      c.fillRect(66, -1, 146, 2);
      c.fillStyle = '#bfcfffaa';
      c.beginPath();
      c.moveTo(182, 0);
      c.lineTo(199, -10);
      c.lineTo(199, 10);
      c.fill();
    }
    c.fillStyle = i % 2 ? '#ff7e43' : '#ffab56';
    c.fillRect(231, -9, 16, 18);
  }
  circle(250, 11, '#ff673c');
  circle(252, 5, '#ffe6a1');
  circle(224, 3, '#fe885c');
  circle(56, 4, '#97c4ee');
  c.lineWidth = 10;
  c.lineJoin = 'round';
  c.strokeStyle = '#baeaff';
  for (let i = 0; i < 2; i++) {
    c.rotate(Math.PI);
    c.beginPath();
    c.moveTo(32, -23);
    c.lineTo(10, 0);
    c.lineTo(32, 23);
    c.stroke();
  }
}

function pit(c: CanvasRenderingContext2D) {
  c.translate(512, 256);
  c.scale(1, 0.75);
  const glow = c.createRadialGradient(0, 0, 28, 0, 0, 514);
  glow.addColorStop(0, '#030519');
  glow.addColorStop(0.48, '#10102a');
  glow.addColorStop(0.72, '#372056');
  glow.addColorStop(1, '#060921');
  c.fillStyle = glow;
  c.fillRect(-512, -342, 1024, 684);
  for (let i = 0; i < 96; i++) {
    c.rotate(tau / 96);
    const warm = i < 48;
    const light = warm ? '#ff7343' : '#53eaff';
    c.fillStyle = '#131630';
    c.fillRect(285, -8, 155, 16);
    c.fillStyle = '#45406d';
    c.fillRect(300, -8, 21, 15);
    c.fillStyle = i % 4 ? light : '#ffffff';
    c.fillRect(295, -6, 4, 12);
    c.fillRect(340 + (i % 3) * 6, -7, 12, 13);
    if (i % 4 === 0) {
      c.fillStyle = '#11142d';
      c.fillRect(375, -11, 92, 22);
      c.fillStyle = light;
      c.fillRect(377, -7, 43, 14);
    }
  }
}

export function pushArena(world: T.Group, pitOffset = -1) {
  const backdrop = new T.Mesh(new T.PlaneGeometry(18, 12), painted(1024, 512, pit));
  backdrop.rotation.x = -Math.PI / 2;
  backdrop.position.set(0, -1.4, pitOffset);
  const platform = new T.Group();
  const face = new T.Mesh(new T.CircleGeometry(1, 80), painted(512, 512, deck));
  face.rotation.x = -Math.PI / 2;
  const side = new T.Mesh(
    new T.CylinderGeometry(1, 0.94, 0.44, 80, 1, true),
    new T.MeshStandardMaterial({ color: 0x524475, metalness: 0.48, roughness: 0.4 }),
  );
  side.position.y = -0.22;
  const band = new T.Mesh(
    new T.CylinderGeometry(0.975, 0.964, 0.066, 80, 1, true),
    new T.MeshBasicMaterial({ color: 0xff662d, toneMapped: false }),
  );
  band.position.y = -0.23;
  platform.add(face, side, band);
  const ballotDeck = new T.Mesh(
    new T.BoxGeometry(12, 0.28, 8),
    new T.MeshStandardMaterial({ color: 0x303452 }),
  );
  ballotDeck.position.y = -0.15;
  world.add(platform, ballotDeck, backdrop);
  return (playing: boolean, elapsed: number, ice: boolean) => {
    ballotDeck.visible = !playing;
    platform.visible = playing;
    if (!playing) return;
    const radius = pushRadius(elapsed);
    platform.scale.set(radius, 1, radius);
    face.material.color.setHex(ice ? 0xa3edff : 0xffffff);
    band.material.color.setHex(ice ? 0x55edff : 0xff662d);
  };
}
