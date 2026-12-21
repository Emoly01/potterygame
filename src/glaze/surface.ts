import { makeRng } from '../lib/random';
import { CLAY_INNER, SurfaceTexture, TEX_H, TEX_W, fillBareClay, paintTestPattern } from '../pot/texture';
import type { Decoration } from './decorations';
import { GLAZES } from './glazes';
import { LayerMap, decorationRows, replayRows, type MaskProvider } from './layers';
import { stampMask } from './stamps';

export const INNER_W = 512;
export const INNER_H = 256;

// Raw glaze colours by code (index 0 unused = bare clay).
const RAW_R = new Float32Array([0, ...GLAZES.map((g) => g.raw.r)]);
const RAW_G = new Float32Array([0, ...GLAZES.map((g) => g.raw.g)]);
const RAW_B = new Float32Array([0, ...GLAZES.map((g) => g.raw.b)]);

/**
 * A pot's decorated surface: the layer maps (which glaze is where, outside and in)
 * and the raw-look textures the renderer samples.
 *
 * Give it the decoration list with setDecorations(); while a band is being painted,
 * show it with setPending(). Appending one decoration only redraws the rows it touches.
 */
export class GlazeSurface {
  readonly outer = new SurfaceTexture(TEX_W, TEX_H);
  readonly inner = new SurfaceTexture(INNER_W, INNER_H);
  /** Outside of the pot: every decoration. */
  readonly layers = new LayerMap(TEX_W, TEX_H);
  /** Inside of the pot: only dips reach it. */
  readonly innerLayers = new LayerMap(INNER_W, INNER_H);

  /** Unglazed clay under everything, outside and in (RGBA). The kiln fires these too. */
  readonly base: Uint8ClampedArray;
  readonly innerBase: Uint8ClampedArray;
  private readonly grain: Uint8Array;
  private readonly innerGrain: Uint8Array;
  private committed: readonly Decoration[] = [];
  private pending: Decoration | null = null;

  constructor(opts: { testPattern?: boolean } = {}) {
    this.base = new Uint8ClampedArray(TEX_W * TEX_H * 4);
    if (opts.testPattern) {
      paintTestPattern(this.outer);
      this.base.set(this.outer.pixels.data);
    } else {
      fillBareClay(this.base, TEX_W, TEX_H);
    }
    this.innerBase = makeInnerClay();
    // Grain is made at half resolution and read once per 2×2 texels (much faster to build).
    this.grain = makeGrain(TEX_W / 2, TEX_H / 2, 11);
    this.innerGrain = makeGrain(INNER_W / 2, INNER_H / 2, 12);
    this.redrawAll();
  }

  get decorations(): readonly Decoration[] {
    return this.committed;
  }

  setDecorations(list: readonly Decoration[]): void {
    const prev = this.committed;
    if (list === prev) return;
    this.committed = list;
    const appended = list.length === prev.length + 1 && prev.every((d, i) => d === list[i]);
    if (!appended) {
      this.pending = null;
      this.redrawAll();
      return;
    }
    const added = list[list.length - 1];
    if (added === this.pending) {
      // The stroke being painted was just committed: it is already on screen.
      this.pending = null;
      return;
    }
    if (this.pending) this.setPending(null);
    this.redrawOuter(...decorationRows(this.layers, added));
    if (added.kind === 'dip') this.redrawInner();
  }

  /** Shows a decoration that is still being made (not yet in the list). */
  setPending(d: Decoration | null): void {
    const old = this.pending;
    if (d === old) return;
    this.pending = d;
    let lo = Infinity;
    let hi = -Infinity;
    for (const x of [old, d]) {
      if (!x) continue;
      const [a, b] = decorationRows(this.layers, x);
      lo = Math.min(lo, a);
      hi = Math.max(hi, b);
    }
    if (lo <= hi) this.redrawOuter(lo, hi);
    if (old?.kind === 'dip' || d?.kind === 'dip') this.redrawInner();
  }

  private all(): readonly Decoration[] {
    return this.pending ? [...this.committed, this.pending] : this.committed;
  }

  private redrawAll(): void {
    this.redrawOuter(0, TEX_H - 1);
    this.redrawInner();
  }

  private redrawOuter(r0: number, r1: number): void {
    replayRows(this.layers, this.all(), r0, r1, stampMask);
    colourRows(this.layers, this.outer, this.base, this.grain, r0, r1);
  }

  private redrawInner(): void {
    const dips = this.all().filter((d) => d.kind === 'dip');
    replayRows(this.innerLayers, dips, 0, INNER_H - 1, stampMask);
    colourRows(this.innerLayers, this.inner, this.innerBase, this.innerGrain, 0, INNER_H - 1);
  }
}

function makeInnerClay(): Uint8ClampedArray {
  const out = new Uint8ClampedArray(INNER_W * INNER_H * 4);
  for (let i = 0; i < INNER_W * INNER_H; i++) {
    out[i * 4] = CLAY_INNER.r;
    out[i * 4 + 1] = CLAY_INNER.g;
    out[i * 4 + 2] = CLAY_INNER.b;
    out[i * 4 + 3] = 255;
  }
  return out;
}

let sharedClay: { base: Uint8ClampedArray; innerBase: Uint8ClampedArray } | null = null;

/**
 * Bare clay, outside and in, exactly as every GlazeSurface starts (it is seeded).
 * Shared and read-only: re-firing a shelved pot uses these instead of a whole surface.
 */
export function bareClay(): { base: Uint8ClampedArray; innerBase: Uint8ClampedArray } {
  if (!sharedClay) {
    const base = new Uint8ClampedArray(TEX_W * TEX_H * 4);
    fillBareClay(base, TEX_W, TEX_H);
    sharedClay = { base, innerBase: makeInnerClay() };
  }
  return sharedClay;
}

/** The layer maps for a decoration list, built from scratch (outside, and inside: dips only). */
export function layersFor(
  decorations: readonly Decoration[],
  masks: MaskProvider = stampMask,
): { layers: LayerMap; innerLayers: LayerMap } {
  const layers = new LayerMap(TEX_W, TEX_H);
  replayRows(layers, decorations, 0, TEX_H - 1, masks);
  const innerLayers = new LayerMap(INNER_W, INNER_H);
  replayRows(innerLayers, decorations.filter((d) => d.kind === 'dip'), 0, INNER_H - 1, masks);
  return { layers, innerLayers };
}

/**
 * Chalky mottling for raw glaze: soft blotches plus fine grain and the odd pale speck.
 * Blotches are diagonal waves, sin(a + b) = sin a·cos b + cos a·sin b, so each costs
 * two products of 1-D tables. Whole numbers of waves round u, so there is no seam.
 */
function makeGrain(w: number, h: number, seed: number): Uint8Array {
  const rand = makeRng(seed);
  const waves = 6;
  const sx: Float32Array[] = [];
  const cx: Float32Array[] = [];
  const sy: Float32Array[] = [];
  const cy: Float32Array[] = [];
  for (let k = 0; k < waves; k++) {
    const fx = (5 + Math.floor(rand() * 26)) * (rand() < 0.5 ? -1 : 1);
    const fy = 5 + rand() * 26;
    const px = rand() * Math.PI * 2;
    const py = rand() * Math.PI * 2;
    const a = [new Float32Array(w), new Float32Array(w)];
    const b = [new Float32Array(h), new Float32Array(h)];
    for (let x = 0; x < w; x++) {
      const t = (x / w) * fx * Math.PI * 2 + px;
      a[0][x] = Math.sin(t);
      a[1][x] = Math.cos(t);
    }
    for (let y = 0; y < h; y++) {
      const t = (y / h) * fy * Math.PI * 2 + py;
      b[0][y] = Math.sin(t);
      b[1][y] = Math.cos(t);
    }
    sx.push(a[0]);
    cx.push(a[1]);
    sy.push(b[0]);
    cy.push(b[1]);
  }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (let k = 0; k < waves; k++) m += sx[k][x] * cy[k][y] + cx[k][x] * sy[k][y];
      let g = 128 + 14 * m + (rand() - 0.5) * 60;
      if (rand() < 0.004) g = 255;
      out[y * w + x] = g < 0 ? 0 : g > 255 ? 255 : g;
    }
  }
  return out;
}

/** Turns a layer map into raw-glaze colours for rows r0..r1. `grain` is half resolution. */
function colourRows(
  map: LayerMap,
  tex: SurfaceTexture,
  base: Uint8ClampedArray,
  grain: Uint8Array,
  r0: number,
  r1: number,
): void {
  const out = tex.pixels.data;
  const { top, under, width: W } = map;
  const gw = W >> 1;
  for (let row = r0; row <= r1; row++) {
    const gRow = (row >> 1) * gw;
    for (let x = 0; x < W; x++) {
      const i = row * W + x;
      const o = i * 4;
      const t = top[i];
      if (t === 0) {
        out[o] = base[o];
        out[o + 1] = base[o + 1];
        out[o + 2] = base[o + 2];
        out[o + 3] = 0; // alpha is gloss: raw clay is matte
        continue;
      }
      // Raw glaze is powdery: lift and drop the colour a little with the grain.
      let k = 0.91 + grain[gRow + (x >> 1)] * (0.17 / 255);
      let r = RAW_R[t];
      let g = RAW_G[t];
      let bl = RAW_B[t];
      const u = under[i];
      if (u !== 0) {
        // Two coats: thicker, a shade darker, and the lower glaze ghosts through.
        r = r * 0.78 + RAW_R[u] * 0.22;
        g = g * 0.78 + RAW_G[u] * 0.22;
        bl = bl * 0.78 + RAW_B[u] * 0.22;
        k *= 0.9;
      }
      out[o] = r * k;
      out[o + 1] = g * k;
      out[o + 2] = bl * k;
      out[o + 3] = 0; // raw glaze is matte
    }
  }
  tex.touch();
}
