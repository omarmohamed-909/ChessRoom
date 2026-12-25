// The same static artwork fits the 12x8 arena on the canvas and the 3D deck.
export function paintBombFloor(c: CanvasRenderingContext2D) {
  const tau = 2 * Math.PI;
  c.save();
  c.translate(480, 300);
  const wash = c.createRadialGradient(0, 0, 25, 0, 0, 480);
  wash.addColorStop(0, '#482652');
  wash.addColorStop(0.73, '#1f1939');
  wash.addColorStop(1, '#100f24');
  c.fillStyle = wash;
  c.fillRect(-480, -300, 960, 600);
  for (let i = -6; i <= 6; i++) {
    c.fillStyle = '#ff764533';
    c.fillRect(i * 70, -286, 52, 572);
  }
  function box(x: number, y: number, w: number, h: number, r: number, color: string) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = color;
    c.fill();
  }
  box(-408, -271, 816, 557, 20, '#09091c');
  box(-405, -277, 810, 554, 18, '#ff9255');
  box(-401, -273, 802, 546, 16, '#2a1837');
  box(-389, -261, 778, 522, 12, '#ff5936');
  box(-385, -257, 770, 514, 8, '#241d3d');
  for (let y = -4; y < 4; y++)
    for (let x = -6; x < 6; x++) {
      const u = x * 64,
        v = y * 64;
      box(u + 1, v + 1, 62, 62, 4, (x + y) % 2 ? '#3c335d' : '#393156');
      c.fillStyle = '#ae89ca36';
      c.fillRect(u + 5, v + 1, 54, 2);
      c.fillStyle = '#201b37';
      c.fillRect(u + 6, v + 6, 3, 3);
    }
  c.save();
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    const w = i % 2 ? 384 : 256,
      h = i % 2 ? 256 : 384;
    for (let x = -w + 8; x < w - 10; x += 22) {
      c.fillStyle = Math.abs(x) < 70 ? '#ff5532' : '#ffc45b';
      c.beginPath();
      c.moveTo(x, h + 5);
      c.lineTo(x + 11, h + 5);
      c.lineTo(x + 17, h + 16);
      c.lineTo(x + 6, h + 16);
      c.fill();
    }
    for (const sign of [-1, 1]) {
      box(sign * (w - 68) - 42, h - 14, 84, 6, 3, '#f79788');
      c.strokeStyle = '#ffbb783e';
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(sign * (w - 55), h - 24);
      c.lineTo(sign * (w - 55), h - 78);
      c.lineTo(sign * (w - 95), h - 118);
      c.lineTo(sign * (w - 95), h - 158);
      c.stroke();
    }
  }
  c.restore();
  for (let i = 0; i < 48; i++) {
    c.rotate(tau / 48);
    c.fillStyle = i % 4 ? '#c98ac455' : '#ff916bba';
    c.fillRect(97, -2, i % 4 ? 7 : 14, 4);
  }
  for (const r of [82, 90, 120]) {
    c.strokeStyle = r === 90 ? '#fc9566a0' : '#bf8eb350';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    c.stroke();
  }
  c.rotate(0.37);
  c.fillStyle = '#24203b';
  c.beginPath();
  c.arc(0, 9, 41, 0, tau);
  c.fill();
  box(-16, -42, 32, 12, 3, '#241e3a');
  c.strokeStyle = '#fb966e';
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(0, -42);
  c.quadraticCurveTo(0, -63, 22, -59);
  c.stroke();
  box(-4, -14, 8, 27, 3, '#fe9b77');
  box(-4, 19, 8, 8, 4, '#fe9b77');
  c.restore();
}
