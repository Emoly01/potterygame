import type { PotGeometry } from './geometry';
import { CLAY_INNER, type SurfaceTexture } from './texture';

export interface ComposeOptions {
  /** Turns, added to u. */
  rotation: number;
  /** 0 = matte bisque, 1 = glassy glaze. */
  gloss: number;
}

// Candlelight is warm: tint the lit result toward amber.
const TINT_R = 1.04;
const TINT_G = 0.95;
const TINT_B = 0.84;
const SPEC_R = 255;
const SPEC_G = 236;
const SPEC_B = 205;

/**
 * Paints the pot into `out` (same size as the geometry). Cheap enough to run every frame:
 * one texture lookup and a multiply per covered pixel.
 */
export function composePot(
  geo: PotGeometry,
  tex: SurfaceTexture,
  out: ImageData,
  opts: ComposeOptions,
): void {
  const { kind, u, v, shade, spec } = geo;
  const texPx = tex.getPixels().data;
  const tw = tex.width;
  const th = tex.height;
  const d = out.data;
  const rot = opts.rotation - Math.floor(opts.rotation);
  const specK = 0.12 + 0.75 * opts.gloss;
  const n = kind.length;

  for (let i = 0; i < n; i++) {
    const k = kind[i];
    const o = i * 4;
    if (k === 0) {
      d[o + 3] = 0;
      continue;
    }
    let r: number, g: number, b: number;
    if (k === 1) {
      let uu = u[i] + rot;
      uu -= Math.floor(uu);
      const tx = Math.min(tw - 1, (uu * tw) | 0);
      const ty = Math.min(th - 1, Math.max(0, ((1 - v[i]) * th) | 0));
      const ti = (ty * tw + tx) * 4;
      r = texPx[ti];
      g = texPx[ti + 1];
      b = texPx[ti + 2];
    } else {
      // Inside wall and floor: bare clay for now. M2 dips can glaze the inside too
      // by sampling the texture here with the same (u, v).
      r = CLAY_INNER.r;
      g = CLAY_INNER.g;
      b = CLAY_INNER.b;
    }
    const sh = shade[i];
    const sp = spec[i] * specK;
    d[o] = r * sh * TINT_R + sp * SPEC_R;
    d[o + 1] = g * sh * TINT_G + sp * SPEC_G;
    d[o + 2] = b * sh * TINT_B + sp * SPEC_B;
    d[o + 3] = 255;
  }
}
