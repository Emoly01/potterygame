import type { SampledProfile } from './profile';

/**
 * Throwing rings: the ridges your fingers leave as the clay turns under them.
 *
 * The wheel's speed while you shape decides how deep they are. A slow wheel drags
 * the clay into deep, uneven ridges; a fast one leaves the wall almost glass-smooth.
 * Each height of the pot remembers how it was thrown, so pulling the belly slowly
 * and the neck fast gives a rippled belly under a smooth neck.
 *
 * Rings are part of the shape (a small ripple on the radius), not paint: they catch
 * the light, show through glaze and survive the kiln.
 */

/** How many heights, foot to lip, remember their own roughness. */
export const RING_BANDS = 24;

/** Roughness per band, 0 (glass-smooth) to 1 (deep, wobbly ridges). Foot first. */
export type Rings = readonly number[];

/** A preset fresh on the wheel: steady, ordinary hand-thrown rings. */
export const DEFAULT_RINGS: Rings = Array.from({ length: RING_BANDS }, () => 0.3);

/** Below this the wheel is stopped, and the clay won't move. */
export const STOPPED = 0.04;

/** Where the pedal sits when you sit down at the wheel. */
export const DEFAULT_SPEED = 0.5;

export function speedWord(speed: number): string {
  if (speed < STOPPED) return 'Stopped';
  if (speed < 0.3) return 'Slow';
  if (speed < 0.7) return 'Steady';
  if (speed < 0.92) return 'Fast';
  return 'Flying';
}

/** Turns per second the wheel makes at a pedal position. */
export function wheelTurnsPerSecond(speed: number): number {
  return speed < STOPPED ? 0 : 0.15 + 1.35 * speed * speed;
}

/** How rough the clay comes out when shaped at this speed. */
export function roughnessFor(speed: number): number {
  const s = Math.min(1, Math.max(0, speed));
  return Math.pow(1 - s, 1.6);
}

/**
 * Shaping at height `v` (0 foot, 1 lip): nearby bands move toward the roughness this
 * speed gives. `amount` (0–1) is how much clay you just moved; small nudges barely
 * change the rings, a long pull sets them.
 */
export function throwRings(rings: Rings, v: number, speed: number, amount: number): Rings {
  const target = roughnessFor(speed);
  const k = Math.min(1, Math.max(0, amount));
  if (k === 0) return rings;
  const width = 1.6 / RING_BANDS;
  return rings.map((r, b) => {
    const bv = (b + 0.5) / RING_BANDS;
    const near = Math.exp(-((bv - v) ** 2) / (2 * width * width));
    return r + (target - r) * k * near;
  });
}

/** Roughness at height v, smoothly between bands. */
export function roughnessAt(rings: Rings, v: number): number {
  const x = Math.min(RING_BANDS - 1, Math.max(0, v * RING_BANDS - 0.5));
  const i = Math.floor(x);
  const t = x - i;
  const a = rings[i];
  const b = rings[Math.min(RING_BANDS - 1, i + 1)];
  return a + (b - a) * t;
}

/** Ridge spacing, in world units (about 3.5 mm). */
const PERIOD = 7;
/** Ridge height at full roughness, and the faint ridges even a fast wheel leaves. */
const DEPTH = 1.05;
const FLOOR = 0.1;

/**
 * Adds the rings to a sampled profile (new arrays; the input is untouched).
 * `pxPerUnit` is the buffer resolution: ridges too fine to draw are faded out
 * rather than left to shimmer.
 */
export function applyRings(s: SampledProfile, rings: Rings, pxPerUnit: number): SampledProfile {
  const n = s.ys.length;
  const periodPx = PERIOD * pxPerUnit;
  const visible = smoothstep(2.5, 5, periodPx);
  if (visible === 0) return s;
  const rs = new Float32Array(n);
  const drs = new Float32Array(n);
  const ripple = new Float32Array(n);
  const H = s.height;
  for (let k = 0; k < n; k++) {
    const y = s.ys[k];
    const v = H > 0 ? y / H : 0;
    const rough = roughnessAt(rings, v);
    // Ridges wander a little in spacing, and rough ones grow a second harmonic.
    const phase = (2 * Math.PI * y) / PERIOD + 0.7 * Math.sin(y / 23) + 0.4 * Math.sin(y / 9.3);
    // Curved so ordinary, steady throwing reads as gentle and a slow wheel as deep.
    const amp = (FLOOR + DEPTH * Math.pow(rough, 1.4)) * visible;
    // No ridges in the foot or on the lip: those get smoothed with a sponge.
    const edge = smoothstep(0, 6, y) * smoothstep(0, 4, H - y);
    ripple[k] = amp * edge * (Math.sin(phase) + 0.35 * rough * Math.sin(2 * phase + 1.1));
    rs[k] = s.rs[k] + ripple[k];
  }
  let maxR = 0;
  for (let k = 0; k < n; k++) {
    const a = ripple[Math.max(0, k - 1)];
    const b = ripple[Math.min(n - 1, k + 1)];
    const dy = (Math.min(n - 1, k + 1) - Math.max(0, k - 1)) * s.step;
    drs[k] = s.drs[k] + (dy > 0 ? (b - a) / dy : 0);
    if (rs[k] > maxR) maxR = rs[k];
  }
  return { ...s, rs, drs, maxR };
}

/** The pot's throwing character overall, for its name and its facts. */
export type Throwing = 'rippled' | 'smooth' | null;

export function throwingOf(rings: Rings): Throwing {
  const avg = rings.reduce((a, b) => a + b, 0) / rings.length;
  if (avg > 0.62) return 'rippled';
  if (avg < 0.12) return 'smooth';
  return null;
}

export function isRings(x: unknown): x is Rings {
  return Array.isArray(x) && x.length === RING_BANDS && x.every((r) => typeof r === 'number' && r >= 0 && r <= 1);
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
