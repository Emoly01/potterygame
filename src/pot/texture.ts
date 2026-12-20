/**
 * The pot's surface, unwrapped.
 *
 * u (0..1) runs once around the pot; v (0..1) runs from foot (0) to lip (1).
 * In the canvas, pixel x = u·width and row 0 is the lip, so the texture reads
 * upright when you look at it. Dips are "fill from row 0 down to a row", bands are
 * horizontal strips, and stamps are images drawn at (u, v) — use drawWrapped so
 * anything crossing the u = 0/1 seam shows on both sides.
 *
 * M2 can paint straight into `ctx` and then call markDirty().
 */
export const TEX_W = 1024;
export const TEX_H = 512;

/** Unglazed clay, as sRGB. */
export const CLAY = { r: 186, g: 128, b: 92 };
/** The inside of the pot: same clay, a touch darker and redder. */
export const CLAY_INNER = { r: 160, g: 100, b: 72 };

export class SurfaceTexture {
  readonly width: number;
  readonly height: number;
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  /** Bumped by markDirty(); renderers can use it to notice changes. */
  version = 0;
  private pixels: ImageData | null = null;

  constructor(width = TEX_W, height = TEX_H) {
    this.width = width;
    this.height = height;
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    const ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('2D canvas not available');
    this.ctx = ctx;
  }

  /** Call after drawing into ctx. */
  markDirty(): void {
    this.pixels = null;
    this.version++;
  }

  /** Cached RGBA pixels for the renderer. */
  getPixels(): ImageData {
    if (!this.pixels) this.pixels = this.ctx.getImageData(0, 0, this.width, this.height);
    return this.pixels;
  }

  /** Texture pixel coordinates for a (u, v) point. */
  uvToPx(u: number, v: number): { x: number; y: number } {
    return { x: (u - Math.floor(u)) * this.width, y: (1 - v) * this.height };
  }

  /** Runs draw() three times, shifted by one texture width each way, so shapes wrap around the seam. */
  drawWrapped(draw: (ctx: CanvasRenderingContext2D) => void): void {
    for (const dx of [-this.width, 0, this.width]) {
      this.ctx.save();
      this.ctx.translate(dx, 0);
      draw(this.ctx);
      this.ctx.restore();
    }
  }
}

const rgb = (c: { r: number; g: number; b: number }, k = 1) =>
  `rgb(${Math.round(c.r * k)}, ${Math.round(c.g * k)}, ${Math.round(c.b * k)})`;

/** Bare clay with faint throwing rings and grog speckle. */
export function paintBareClay(tex: SurfaceTexture, seed = 7): void {
  const { ctx, width: w, height: h } = tex;
  const img = ctx.createImageData(w, h);
  const d = img.data;
  let s = seed >>> 0 || 1;
  const rand = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
  // One brightness value per row: the ridges your fingers leave on the wheel.
  const rows = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    const v = y / h;
    rows[y] =
      1 +
      0.045 * Math.sin(v * 190) +
      0.03 * Math.sin(v * 71 + 1.3) +
      0.02 * Math.sin(v * 23 + 0.4);
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let k = rows[y] + (rand() - 0.5) * 0.05;
      if (rand() < 0.004) k *= 0.72; // grog speck
      d[i] = CLAY.r * k;
      d[i + 1] = CLAY.g * k;
      d[i + 2] = CLAY.b * k;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  tex.markDirty();
}

/**
 * Placeholder pattern for M1: a checker in two clays, numbered meridians, a hue ribbon
 * and height lines, so rotation, shading and the (u, v) mapping are easy to check by eye.
 */
export function paintTestPattern(tex: SurfaceTexture): void {
  const { ctx, width: w, height: h } = tex;
  const cols = 16;
  const rows = 8;
  const cw = w / cols;
  const rh = h / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = rgb(CLAY, (r + c) % 2 === 0 ? 1.08 : 0.86);
      ctx.fillRect(c * cw, r * rh, cw + 1, rh + 1);
    }
  }

  // Hue ribbon near the lip: one trip round the colour wheel per trip round the pot.
  const ribbonTop = rh * 0.55;
  const ribbonH = rh * 0.6;
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  for (let i = 0; i <= 12; i++) grad.addColorStop(i / 12, `hsl(${i * 30}, 45%, 58%)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, ribbonTop, w, ribbonH);

  // Height lines at v = 0.25, 0.5, 0.75.
  ctx.strokeStyle = 'rgba(40, 24, 16, 0.75)';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]);
  for (const v of [0.25, 0.5, 0.75]) {
    const y = (1 - v) * h;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Meridians every 1/16 turn, numbered so you can watch them come round.
  ctx.strokeStyle = 'rgba(40, 24, 16, 0.35)';
  ctx.lineWidth = 2;
  ctx.fillStyle = 'rgba(40, 24, 16, 0.85)';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let c = 0; c < cols; c++) {
    const x = c * cw;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
    ctx.fillText(String(c), x + cw / 2, h * 0.5 - rh / 2);
  }

  // Front marker at u = 0 (faces you when rotation is 0), drawn across the seam.
  tex.drawWrapped((c) => {
    c.fillStyle = 'rgba(232, 131, 58, 0.95)';
    c.beginPath();
    c.arc(0, h * 0.5 + rh * 1.1, rh * 0.38, 0, Math.PI * 2);
    c.fill();
  });

  tex.markDirty();
}
