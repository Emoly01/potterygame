/**
 * A pot's shape is a profile: control points from foot (y = 0) to lip,
 * each giving the radius at that height. The other side is the mirror image.
 *
 * Units are "world units": 1 unit = 0.5 mm of clay, so a 200-unit mug is 10 cm.
 */

export interface ProfilePoint {
  /** Height above the foot. points[0].y is always 0; the last point is the lip. */
  y: number;
  /** Radius at that height. */
  r: number;
}

export interface Profile {
  points: ProfilePoint[];
}

export const MIN_R = 10;
export const MAX_R = 150;
/** The foot has to be wide enough to stand on. */
export const MIN_FOOT_R = 26;
export const MIN_HEIGHT = 70;
export const MAX_HEIGHT = 360;
export const CM_PER_UNIT = 0.05;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function profileHeight(p: Profile): number {
  return p.points[p.points.length - 1].y;
}

export function clampRadius(index: number, r: number): number {
  return clamp(r, index === 0 ? MIN_FOOT_R : MIN_R, MAX_R);
}

/** Returns a new profile with point `index` at radius `r` (clamped). */
export function setPointRadius(p: Profile, index: number, r: number): Profile {
  const points = p.points.map((pt, i) => (i === index ? { ...pt, r: clampRadius(i, r) } : pt));
  return { points };
}

/** Returns a new profile stretched or squashed to `height` (clamped). The foot stays at 0. */
export function setHeight(p: Profile, height: number): Profile {
  const h = clamp(height, MIN_HEIGHT, MAX_HEIGHT);
  const k = h / profileHeight(p);
  return { points: p.points.map((pt) => ({ y: pt.y * k, r: pt.r })) };
}

/** Builds a profile from heights given as fractions (0..1) of `height`. */
export function makeProfile(height: number, ts: number[], rs: number[]): Profile {
  if (ts.length !== rs.length) throw new Error('makeProfile: ts and rs differ in length');
  return {
    points: ts.map((t, i) => ({ y: t * height, r: clampRadius(i, rs[i]) })),
  };
}

/** The profile sampled densely along its height, smoothed with a spline. */
export interface SampledProfile {
  height: number;
  /** Distance between samples, in world units. */
  step: number;
  ys: Float32Array;
  rs: Float32Array;
  /** dr/dy at each sample, for shading normals. */
  drs: Float32Array;
  maxR: number;
}

/**
 * Smooths the profile with a Catmull-Rom spline in function form (r as a function of y).
 * Because y is the parameter, heights never fold back on themselves, and the radius
 * is clamped afterwards so overshoot can't pinch the pot shut.
 */
export function sampleProfile(p: Profile, step = 1): SampledProfile {
  const pts = p.points;
  const n = pts.length;
  const height = profileHeight(p);

  // Catmull-Rom tangents (finite differences over uneven spacing).
  const m = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    m[i] = (b.r - a.r) / (b.y - a.y);
  }

  const count = Math.max(2, Math.ceil(height / step) + 1);
  const realStep = height / (count - 1);
  const ys = new Float32Array(count);
  const rs = new Float32Array(count);
  const drs = new Float32Array(count);
  let seg = 0;
  let maxR = 0;

  for (let k = 0; k < count; k++) {
    const y = k === count - 1 ? height : k * realStep;
    while (seg < n - 2 && y > pts[seg + 1].y) seg++;
    const p0 = pts[seg];
    const p1 = pts[seg + 1];
    const h = p1.y - p0.y;
    const t = h > 0 ? (y - p0.y) / h : 0;
    const t2 = t * t;
    const t3 = t2 * t;
    const r =
      (2 * t3 - 3 * t2 + 1) * p0.r +
      (t3 - 2 * t2 + t) * h * m[seg] +
      (-2 * t3 + 3 * t2) * p1.r +
      (t3 - t2) * h * m[seg + 1];
    ys[k] = y;
    rs[k] = clamp(r, MIN_R * 0.8, MAX_R);
    if (rs[k] > maxR) maxR = rs[k];
  }

  for (let k = 0; k < count; k++) {
    const a = Math.max(0, k - 1);
    const b = Math.min(count - 1, k + 1);
    drs[k] = (rs[b] - rs[a]) / (ys[b] - ys[a]);
  }

  return { height, step: realStep, ys, rs, drs, maxR };
}

/** Radius at height y, read from a sampled profile (linear between samples). */
export function radiusAt(s: SampledProfile, y: number): number {
  const f = clamp(y / s.step, 0, s.rs.length - 1);
  const i = Math.min(Math.floor(f), s.rs.length - 2);
  const t = f - i;
  return s.rs[i] * (1 - t) + s.rs[i + 1] * t;
}
