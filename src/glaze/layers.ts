import {
  bandCovers,
  bandHalfWidth,
  dipEdge,
  wobble,
  type Band,
  type Decoration,
  type Dip,
  type Stamp,
  type StampShape,
} from './decorations';
import { glazeCode } from './glazes';

/**
 * Which glaze is where, at texture resolution. Pure data: no DOM, so it is testable
 * and M3 can read it to work out the fired result of every overlap.
 *
 * Row 0 is the lip (v = 1), the last row is the foot (v = 0); x = u · width.
 * Codes are 1-based glaze codes (see glazeCode); 0 = bare clay.
 */
export class LayerMap {
  readonly width: number;
  readonly height: number;
  /** The glaze on top at each texel. */
  readonly top: Uint8Array;
  /** The glaze directly underneath it, if a second glaze went over a first. */
  readonly under: Uint8Array;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.top = new Uint8Array(width * height);
    this.under = new Uint8Array(width * height);
  }

  clearRows(r0: number, r1: number): void {
    const a = r0 * this.width;
    const b = (r1 + 1) * this.width;
    this.top.fill(0, a, b);
    this.under.fill(0, a, b);
  }

  /** Lays glaze `code` over texel i. Re-coating with the same glaze changes nothing. */
  lay(i: number, code: number): void {
    const t = this.top[i];
    if (t === code) return;
    if (t !== 0) this.under[i] = t;
    this.top[i] = code;
  }

  /** v at the centre of a row. */
  rowV(row: number): number {
    return 1 - (row + 0.5) / this.height;
  }

  /** Row whose centre is nearest to v (unclamped). */
  vRow(v: number): number {
    return (1 - v) * this.height - 0.5;
  }
}

/** A stamp shape rasterised to a w×h grid of 0/1. */
export interface StampMask {
  w: number;
  h: number;
  data: Uint8Array;
}

export type MaskProvider = (shape: StampShape, w: number, h: number) => StampMask;

/** Inclusive row range a decoration can touch, clamped to the map. */
export function decorationRows(map: LayerMap, d: Decoration): [number, number] {
  const last = map.height - 1;
  const clamp = (r: number) => Math.max(0, Math.min(last, r));
  switch (d.kind) {
    case 'dip': {
      // From the lip down to the lowest point of the edge.
      const lowest = d.v - Math.abs(d.tilt) - 0.01;
      return [0, clamp(Math.ceil(map.vRow(lowest)) + 1)];
    }
    case 'band': {
      const hw = d.halfWidth * 1.35; // width wobble (12%) plus centre wobble (18%)
      return [clamp(Math.floor(map.vRow(d.v + hw)) - 1), clamp(Math.ceil(map.vRow(d.v - hw)) + 1)];
    }
    case 'stamp':
      return [clamp(Math.floor(map.vRow(d.v + d.h / 2)) - 1), clamp(Math.ceil(map.vRow(d.v - d.h / 2)) + 1)];
  }
}

/** Applies one decoration to rows r0..r1 (inclusive) of the map. */
export function applyDecoration(map: LayerMap, d: Decoration, r0: number, r1: number, masks: MaskProvider): void {
  switch (d.kind) {
    case 'dip':
      return applyDip(map, d, r0, r1);
    case 'band':
      return applyBand(map, d, r0, r1);
    case 'stamp':
      return applyStamp(map, d, r0, r1, masks);
  }
}

function applyDip(map: LayerMap, d: Dip, r0: number, r1: number): void {
  const { width: W } = map;
  const code = glazeCode(d.glaze);
  for (let x = 0; x < W; x++) {
    const edge = dipEdge(d, (x + 0.5) / W);
    // Covered rows are those whose centre is at or above the edge.
    const end = Math.min(r1, Math.floor(map.vRow(edge)));
    for (let row = r0; row <= end; row++) map.lay(row * W + x, code);
  }
}

function applyBand(map: LayerMap, b: Band, r0: number, r1: number): void {
  const { width: W } = map;
  const code = glazeCode(b.glaze);
  for (let x = 0; x < W; x++) {
    const u = (x + 0.5) / W;
    if (!bandCovers(b, u)) continue;
    const hw = bandHalfWidth(b, u);
    const centre = b.v + wobble(b.seed + 1, u, b.halfWidth * 0.18);
    const top = Math.max(r0, Math.ceil(map.vRow(centre + hw)));
    const bottom = Math.min(r1, Math.floor(map.vRow(centre - hw)));
    for (let row = top; row <= bottom; row++) map.lay(row * W + x, code);
  }
}

function applyStamp(map: LayerMap, s: Stamp, r0: number, r1: number, masks: MaskProvider): void {
  const { width: W, height: H } = map;
  const mw = Math.max(2, Math.round(s.w * W));
  const mh = Math.max(2, Math.round(s.h * H));
  const mask = masks(s.shape, mw, mh);
  const code = glazeCode(s.glaze);
  const x0 = Math.round(s.u * W - mw / 2);
  const y0 = Math.round(map.vRow(s.v) - mh / 2);
  for (let my = 0; my < mh; my++) {
    const row = y0 + my;
    if (row < r0 || row > r1 || row < 0 || row >= H) continue;
    for (let mx = 0; mx < mw; mx++) {
      if (!mask.data[my * mw + mx]) continue;
      const x = (((x0 + mx) % W) + W) % W; // wraps round the seam
      map.lay(row * W + x, code);
    }
  }
}

/** Clears rows r0..r1 and replays every decoration into them, in order. */
export function replayRows(
  map: LayerMap,
  decorations: readonly Decoration[],
  r0: number,
  r1: number,
  masks: MaskProvider,
): void {
  map.clearRows(r0, r1);
  for (const d of decorations) {
    const [a, b] = decorationRows(map, d);
    const lo = Math.max(a, r0);
    const hi = Math.min(b, r1);
    if (lo <= hi) applyDecoration(map, d, lo, hi, masks);
  }
}
