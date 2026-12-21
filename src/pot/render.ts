import type { PotGeometry } from './geometry';
import type { SurfaceTexture } from './texture';

export interface ComposeOptions {
  /** Turns, added to u. */
  rotation: number;
  /** Seconds, for things that pulse and shimmer. */
  time: number;
  /** Hold glow at its average brightness instead of pulsing (for still pictures). */
  steady?: boolean;
}

// Candlelight is warm: tint the lit result toward amber.
const TINT_R = 1.04;
const TINT_G = 0.95;
const TINT_B = 0.84;
const SPEC_R = 255;
const SPEC_G = 236;
const SPEC_B = 205;
const TAU = Math.PI * 2;

/**
 * Paints the pot into `out` (same size as the geometry). Cheap enough to run every frame:
 * a texture lookup and a multiply per covered pixel, plus glow and shimmer where the
 * texture has them.
 *
 * Texture alpha is gloss: it scales the specular highlight from bisque-matte to glassy.
 */
export function composePot(
  geo: PotGeometry,
  tex: SurfaceTexture,
  innerTex: SurfaceTexture,
  out: ImageData,
  opts: ComposeOptions,
): void {
  const { kind, u, v, shade, spec } = geo;
  const d = out.data;
  const rot = opts.rotation - Math.floor(opts.rotation);
  const time = opts.time;
  const steady = opts.steady === true;
  const n = kind.length;

  for (let i = 0; i < n; i++) {
    const k = kind[i];
    const o = i * 4;
    if (k === 0) {
      d[o + 3] = 0;
      continue;
    }
    // Outside wall samples the surface; inside wall and floor sample the inside.
    const t = k === 1 ? tex : innerTex;
    const tw = t.width;
    const th = t.height;
    let uu = u[i] + rot;
    uu -= Math.floor(uu);
    const tx = Math.min(tw - 1, (uu * tw) | 0);
    const ty = Math.min(th - 1, Math.max(0, ((1 - v[i]) * th) | 0));
    const ti = (ty * tw + tx) * 4;
    const px = t.pixels.data;

    const sh = shade[i];
    const sp = spec[i] * (0.1 + 0.9 * (px[ti + 3] / 255));
    let r = px[ti] * sh * TINT_R + sp * SPEC_R;
    let g = px[ti + 1] * sh * TINT_G + sp * SPEC_G;
    let b = px[ti + 2] * sh * TINT_B + sp * SPEC_B;

    const shim = t.shimmer;
    if (shim !== null) {
      const s = shim[ti >> 2];
      if (s > 0) {
        // Opalescence: colour that slides across the surface as the pot turns.
        const p = TAU * (u[i] * 2.5 + uu * 4 + v[i] * 3) + time * 0.7;
        const a = (s / 255) * 60 * (0.35 + 0.65 * Math.min(1, sh));
        r += a * (0.5 + 0.5 * Math.sin(p)) - a * 0.25;
        g += a * (0.5 + 0.5 * Math.sin(p + 2.09)) - a * 0.25;
        b += a * (0.5 + 0.5 * Math.sin(p + 4.19)) - a * 0.1;
      }
    }

    const glow = t.glow;
    if (glow !== null && (glow[ti] | glow[ti + 1] | glow[ti + 2]) !== 0) {
      // Emissive: not shaded by the candle, it makes its own light. It breathes.
      const pulse = steady ? 0.7 : 0.7 + 0.3 * Math.sin(time * 2.4 + (glow[ti + 3] / 255) * TAU);
      r += glow[ti] * pulse;
      g += glow[ti + 1] * pulse;
      b += glow[ti + 2] * pulse;
    }

    d[o] = r;
    d[o + 1] = g;
    d[o + 2] = b;
    d[o + 3] = 255;
  }
}
