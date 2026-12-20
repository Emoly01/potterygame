import { makeRng } from '../lib/random';

/**
 * The pot's surface, unwrapped.
 *
 * u (0..1) runs once around the pot; v (0..1) runs from foot (0) to lip (1).
 * Pixel x = u·width and row 0 is the lip, so the texture reads upright when you
 * look at it. The renderer samples `pixels`; anything that changes them calls touch().
 *
 * The alpha channel of `pixels` is gloss (0 matte – 255 glassy), not transparency.
 * Fired surfaces may also carry glow (emissive) and shimmer (opalescence) maps.
 */
export const TEX_W = 2048;
export const TEX_H = 1024;

/** Unglazed clay, as sRGB. */
export const CLAY = { r: 186, g: 128, b: 92 };
/** The inside of the pot: same clay, a touch darker and redder. */
export const CLAY_INNER = { r: 160, g: 100, b: 72 };

export class SurfaceTexture {
  readonly width: number;
  readonly height: number;
  readonly pixels: ImageData;
  /** Bumped by touch(); renderers can use it to notice changes. */
  version = 0;
  /** Emissive light, RGBA per texel: rgb colour, a = pulse phase. */
  glow: Uint8ClampedArray | null = null;
  /** Opalescent shimmer strength per texel. */
  shimmer: Uint8Array | null = null;

  constructor(width = TEX_W, height = TEX_H) {
    this.width = width;
    this.height = height;
    this.pixels = new ImageData(width, height);
  }

  /** Call after changing `pixels`. */
  touch(): void {
    this.version++;
  }

  /** Draw on the texture with the canvas 2D API (handy for one-off patterns). */
  paint(draw: (ctx: CanvasRenderingContext2D) => void): void {
    const canvas = document.createElement('canvas');
    canvas.width = this.width;
    canvas.height = this.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.putImageData(this.pixels, 0, 0);
    draw(ctx);
    this.pixels.data.set(ctx.getImageData(0, 0, this.width, this.height).data);
    this.touch();
  }
}

/** Bare clay with faint throwing rings and grog speckle, written into `out` (RGBA). */
export function fillBareClay(out: Uint8ClampedArray, w: number, h: number, seed = 7): void {
  const rand = makeRng(seed);
  // One brightness value per row: the ridges your fingers leave on the wheel.
  const rows = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    const v = y / h;
    rows[y] = 1 + 0.045 * Math.sin(v * 190) + 0.03 * Math.sin(v * 71 + 1.3) + 0.02 * Math.sin(v * 23 + 0.4);
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let k = rows[y] + (rand() - 0.5) * 0.05;
      if (rand() < 0.003) k *= 0.72; // grog speck
      out[i] = CLAY.r * k;
      out[i + 1] = CLAY.g * k;
      out[i + 2] = CLAY.b * k;
      out[i + 3] = 255;
    }
  }
}

const rgb = (c: { r: number; g: number; b: number }, k = 1) =>
  `rgb(${Math.round(c.r * k)}, ${Math.round(c.g * k)}, ${Math.round(c.b * k)})`;

/**
 * Debug pattern: a checker in two clays, numbered meridians, a hue ribbon and height
 * lines, so rotation, shading and the (u, v) mapping are easy to check by eye.
 * Open the app with ?testpattern to throw on it.
 */
export function paintTestPattern(tex: SurfaceTexture): void {
  tex.paint((ctx) => {
    const { width: w, height: h } = tex;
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
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    for (let i = 0; i <= 12; i++) grad.addColorStop(i / 12, `hsl(${i * 30}, 45%, 58%)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, rh * 0.55, w, rh * 0.6);
    ctx.strokeStyle = 'rgba(40, 24, 16, 0.75)';
    ctx.lineWidth = 6;
    ctx.setLineDash([28, 20]);
    for (const v of [0.25, 0.5, 0.75]) {
      ctx.beginPath();
      ctx.moveTo(0, (1 - v) * h);
      ctx.lineTo(w, (1 - v) * h);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(40, 24, 16, 0.35)';
    ctx.lineWidth = 4;
    ctx.fillStyle = 'rgba(40, 24, 16, 0.85)';
    ctx.font = `bold ${Math.round(h / 15)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let c = 0; c < cols; c++) {
      ctx.beginPath();
      ctx.moveTo(c * cw, 0);
      ctx.lineTo(c * cw, h);
      ctx.stroke();
      ctx.fillText(String(c), c * cw + cw / 2, h * 0.5 - rh / 2);
    }
    // Front marker at u = 0, drawn on both sides of the seam.
    ctx.fillStyle = 'rgba(232, 131, 58, 0.95)';
    for (const x of [0, w]) {
      ctx.beginPath();
      ctx.arc(x, h * 0.5 + rh * 1.1, rh * 0.38, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}
