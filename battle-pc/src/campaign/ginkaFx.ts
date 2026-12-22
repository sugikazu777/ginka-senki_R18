// A burst of silver petals echoes the movie's sword arc on the board.
type Brush = CanvasRenderingContext2D;
const unit = (x: number) => Math.max(0, Math.min(1, x));

function ray(c: Brush, angle: number, color: string, length: number, width: number) {
  c.save();
  c.rotate(angle);
  // Tapered translucent layers avoid a full-width blur on every frame of the slash.
  for (const [fill, w] of [[color + '19', width * 4], [color + '4a', width * 2],
    [color, width], ['#fffef6', width * .38]] as const) {
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(-length, 0);
    c.quadraticCurveTo(0, -w * 1.6, length, 0);
    c.quadraticCurveTo(0, w * 1.6, -length, 0);
    c.fill();
  }
  c.restore();
}

export function silverBloom(c: Brush, progress: number, radius: number) {
  if (progress <= 0 || progress >= 1) return;
  c.save();
  const t = progress, travel = 1 - (1 - t) ** 3;
  c.globalAlpha = unit(1 - t * 2.4);
  ray(c, -.36, '#ffb743', radius * 1.25, radius * .052);
  ray(c, .83, '#91dbff', radius * .9, radius * .065);
  c.fillStyle = '#fff3ce1a';
  for (let ring = 12; ring > 0; ring--) {
    c.beginPath();
    c.arc(0, 0, radius * .0035 * ring * ring, 0, 2 * Math.PI);
    c.fill();
  }
  for (let i = 0; i < 30; i++) {
    const a = i * 2.4, d = radius * travel * (.35 + (i * 7 % 17) / 25);
    const size = radius * (.023 + (i % 5) * .006);
    c.save();
    c.translate(Math.cos(a) * d, Math.sin(a) * d * .83 + radius * t * (t - .55));
    c.rotate(a + t * (i % 2 ? 5 : -4));
    c.scale(size, size * (.25 + .75 * Math.abs(Math.cos(i + t * 6))));
    c.globalAlpha = unit((1 - t) * 2.5);
    c.fillStyle = i % 4 ? '#fffefa' : '#ffe5a6';
    c.beginPath();
    c.moveTo(-1.5, 0);
    c.bezierCurveTo(.2, -1, 1.3, -.65, 1, 0);
    c.bezierCurveTo(.8, .75, -.7, .45, -1.5, 0);
    c.fill();
    c.restore();
  }
  c.restore();
}
