import type { GlazeId } from './glazes';

/**
 * Decorations are stored as actions in (u, v) space: u goes once round the pot
 * (0..1, wraps), v runs from foot (0) to lip (1). The surface is rebuilt by replaying
 * them in order, so undo/redo is just a different list, and each action carries
 * its own seed so a replay always looks the same.
 */
export type StampShape = 'moon' | 'star' | 'leaf' | 'eye' | 'spiral' | 'crowFoot';

export interface Dip {
  kind: 'dip';
  glaze: GlazeId;
  /** The dip line passes through (u, v)... */
  u: number;
  v: number;
  /** ...and swings up and down by this much round the pot (a slanted dip). 0 = level. */
  tilt: number;
  seed: number;
}

export interface Band {
  kind: 'band';
  glaze: GlazeId;
  /** Centre height of the stripe and half its width, in v. */
  v: number;
  halfWidth: number;
  /** Where the brush started, and how far round it went (1 = all the way). */
  u0: number;
  span: number;
  seed: number;
}

export interface Stamp {
  kind: 'stamp';
  glaze: GlazeId;
  shape: StampShape;
  /** Centre, and size in u and v (so it keeps its look on any pot). */
  u: number;
  v: number;
  w: number;
  h: number;
}

export type Decoration = Dip | Band | Stamp;

export type Tool = 'turn' | 'dip' | 'band' | 'stamp';
export type BandSize = 'S' | 'M' | 'L';

/** Brush widths, in world units (1 unit = 0.5 mm). */
export const BAND_WIDTHS: Record<BandSize, number> = { S: 6, M: 12, L: 22 };
/** Stamp size on the pot, in world units. */
export const STAMP_SIZE = 34;
/** The steepest a dip line may slant, in v. */
export const MAX_DIP_TILT = 0.22;

export const wrap01 = (u: number) => u - Math.floor(u);

/** Shortest signed distance from a to b round the pot. */
export function uDelta(a: number, b: number): number {
  const d = wrap01(b - a);
  return d > 0.5 ? d - 1 : d;
}

/** A small, seeded, hand-made wobble that is periodic in u (no seam). */
export function wobble(seed: number, u: number, amp: number): number {
  const p1 = (seed % 997) * 0.37;
  const p2 = (seed % 613) * 0.91;
  const p3 = (seed % 211) * 1.73;
  const t = 2 * Math.PI * u;
  return amp * (0.55 * Math.sin(3 * t + p1) + 0.3 * Math.sin(7 * t + p2) + 0.15 * Math.sin(17 * t + p3));
}

/** Height (v) of a dip's edge at u. Everything above it is glazed. */
export function dipEdge(d: Dip, u: number): number {
  return d.v + d.tilt * Math.sin(2 * Math.PI * uDelta(d.u, u)) + wobble(d.seed, u, 0.006);
}

/**
 * Builds a dip from a line dragged from a to b on the pot. A level line (or a tap)
 * gives a level dip; a slanted line gives a dip whose edge follows it.
 */
export function dipFromLine(
  glaze: GlazeId,
  a: { u: number; v: number },
  b: { u: number; v: number },
  seed: number,
): Dip {
  const du = uDelta(a.u, b.u);
  if (Math.abs(du) < 0.02) return { kind: 'dip', glaze, u: b.u, v: b.v, tilt: 0, seed };
  const slope = (b.v - a.v) / du; // dv/du along the line
  const tilt = Math.max(-MAX_DIP_TILT, Math.min(MAX_DIP_TILT, slope / (2 * Math.PI)));
  return { kind: 'dip', glaze, u: wrap01(a.u + du / 2), v: (a.v + b.v) / 2, tilt, seed };
}

/** Is u inside the stretch of the pot a band covers? */
export function bandCovers(b: Band, u: number): boolean {
  if (b.span >= 1) return true;
  return wrap01(u - b.u0) <= b.span;
}

/** Half-width of a band at u, with a little hand wobble. */
export function bandHalfWidth(b: Band, u: number): number {
  return b.halfWidth * (1 + wobble(b.seed, u, 0.12));
}

export function newSeed(): number {
  return (Math.random() * 0x7fffffff) | 0;
}
