import type { TexBuffers } from '../kiln/kiln';

/**
 * Shrinks a fired texture by a whole factor (box filter), for the shelf.
 * Colour, gloss and shimmer are averaged; glow is averaged too, but keeps the
 * pulse phase of its brightest texel (averaging phases would mean nothing).
 */
export function downsample(b: TexBuffers, factor: number): TexBuffers {
  const W = Math.floor(b.width / factor);
  const H = Math.floor(b.height / factor);
  const n = factor * factor;
  const pixels = new Uint8ClampedArray(W * H * 4);
  const glow = b.glow ? new Uint8ClampedArray(W * H * 4) : null;
  const shimmer = b.shimmer ? new Uint8Array(W * H) : null;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, bl = 0, a = 0;
      let gr = 0, gg = 0, gb = 0, best = -1, phase = 0;
      let sh = 0;
      for (let dy = 0; dy < factor; dy++) {
        const row = (y * factor + dy) * b.width + x * factor;
        for (let dx = 0; dx < factor; dx++) {
          const i = row + dx;
          const o = i * 4;
          r += b.pixels[o];
          g += b.pixels[o + 1];
          bl += b.pixels[o + 2];
          a += b.pixels[o + 3];
          if (b.glow) {
            const s = b.glow[o] + b.glow[o + 1] + b.glow[o + 2];
            gr += b.glow[o];
            gg += b.glow[o + 1];
            gb += b.glow[o + 2];
            if (s > best) {
              best = s;
              phase = b.glow[o + 3];
            }
          }
          if (b.shimmer) sh += b.shimmer[i];
        }
      }
      const t = y * W + x;
      const o = t * 4;
      pixels[o] = r / n;
      pixels[o + 1] = g / n;
      pixels[o + 2] = bl / n;
      pixels[o + 3] = a / n;
      if (glow) {
        glow[o] = gr / n;
        glow[o + 1] = gg / n;
        glow[o + 2] = gb / n;
        glow[o + 3] = phase;
      }
      if (shimmer) shimmer[t] = Math.round(sh / n);
    }
  }
  return { width: W, height: H, pixels, glow, shimmer };
}

/** A shelf thumbnail: the fired pot at a quarter of the resolution, outside and in. */
export interface Thumb {
  outer: TexBuffers;
  inner: TexBuffers;
}

export const THUMB_FACTOR = 4;

export function makeThumb(full: { outer: TexBuffers; inner: TexBuffers }): Thumb {
  return { outer: downsample(full.outer, THUMB_FACTOR), inner: downsample(full.inner, THUMB_FACTOR) };
}
