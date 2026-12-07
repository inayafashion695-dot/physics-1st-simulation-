export function isDarkMode(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
}

export function prepHiDPICanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D
): { w: number; h: number; dark: boolean } {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const targetW = Math.max(1, Math.floor(rect.width * dpr));
  const targetH = Math.max(1, Math.floor(rect.height * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const dark = isDarkMode();
  ctx.fillStyle = dark ? '#0f172a' : '#ffffff';
  ctx.fillRect(0, 0, rect.width, rect.height);
  return { w: rect.width, h: rect.height, dark };
}

export function drawGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  step: number,
  dark: boolean
): void {
  ctx.save();
  ctx.strokeStyle = dark ? 'rgba(148,163,184,0.09)' : 'rgba(15,23,42,0.055)';
  ctx.lineWidth = 1;
  for (let x = step; x < w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = step; y < h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  lineWidth = 2.2,
  headLen = 9,
  label?: string,
  labelOffset: { dx?: number; dy?: number } = {}
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 2) return;
  const angle = Math.atan2(dy, dx);
  const effHead = Math.min(headLen, len * 0.45);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - effHead * 0.7 * Math.cos(angle), y2 - effHead * 0.7 * Math.sin(angle));
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(
    x2 - effHead * Math.cos(angle - Math.PI / 6),
    y2 - effHead * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    x2 - effHead * Math.cos(angle + Math.PI / 6),
    y2 - effHead * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();

  if (label) {
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    const mx = (x1 + x2) / 2 + (labelOffset.dx ?? 6);
    const my = (y1 + y2) / 2 + (labelOffset.dy ?? -6);
    ctx.fillText(label, mx, my);
  }
  ctx.restore();
}

export function gaussianRandom(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}
