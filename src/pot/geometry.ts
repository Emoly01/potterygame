import type { SampledProfile } from './profile';
import { COS_T, SIN_T } from './view';

/**
 * Per-pixel geometry for one pot shape at one resolution (a small G-buffer).
 *
 * Rotation never changes the geometry, only which texel lands on each pixel, so
 * this is rebuilt only when the profile or the size changes. Each frame,
 * composePot() just adds the rotation to `u`, samples the texture and shades.
 */
export interface PotGeometry {
  width: number;
  height: number;
  /** Buffer pixels per world unit. */
  scale: number;
  /** World x of the buffer's left edge, and world screen-Y (up) of its top edge. */
  left: number;
  top: number;
  /** World height of the pot (for the rim and handles). */
  potHeight: number;
  /** Surface kind per pixel: 0 empty, 1 outside wall, 2 inside wall, 3 inside floor. */
  kind: Uint8Array;
  /** Angle around the pot as a fraction of a turn, before rotation. */
  u: Float32Array;
  /** Height on the pot, 0 at the foot and 1 at the lip. */
  v: Float32Array;
  /** Diffuse light multiplier (ambient + diffuse + occlusion). */
  shade: Float32Array;
  /** Specular highlight strength, before gloss. */
  spec: Float32Array;
}

const KIND_OUTER = 1;
const KIND_INNER = 2;
const KIND_FLOOR = 3;

// Candlelight from the upper left, a little in front.
const L = normalize(-0.5, 0.62, 0.72);
// Ember fill from the right, from the kiln.
const L2 = normalize(0.85, 0.05, 0.35);
// Direction toward the camera.
const V = [0, SIN_T, COS_T] as const;
const H = normalize(L[0] + V[0], L[1] + V[1], L[2] + V[2]);

function normalize(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

/** Floor of the inside of the pot: the clay has some thickness at the bottom. */
export function floorHeight(potHeight: number): number {
  return Math.min(18, Math.max(8, potHeight * 0.07));
}

export function buildPotGeometry(prof: SampledProfile, scale: number): PotGeometry {
  const c = COS_T;
  const s = SIN_T;
  const { ys, rs, drs, height: potH } = prof;
  const n = ys.length;

  let maxY = -Infinity;
  let minY = Infinity;
  for (let i = 0; i < n; i++) {
    maxY = Math.max(maxY, ys[i] * c + rs[i] * s);
    minY = Math.min(minY, ys[i] * c - rs[i] * s);
  }
  maxY += 2;
  minY -= 2;

  const W = Math.ceil(2 * (prof.maxR + 2) * scale);
  // Recompute the half-width from W so column j and column W-1-j are exact mirrors.
  const halfW = W / (2 * scale);
  const Hh = Math.ceil((maxY - minY) * scale);
  const size = W * Hh;

  const depth = new Float32Array(size).fill(-Infinity);
  const gy = new Float32Array(size);
  const gz = new Float32Array(size);
  const gdr = new Float32Array(size);
  const kind = new Uint8Array(size);

  const yFloor = floorHeight(potH);
  const iFloor = Math.min(n - 1, Math.ceil(yFloor / prof.step));

  // The pot is mirror-symmetric, so only the right half is rasterized; every write
  // also lands in the mirrored column.
  let col = 0;
  let mcol = 0;

  /**
   * Draws one piece of wall (between two profile samples) into the current column,
   * with a depth test. Outside and inside share the same zero-thickness wall: wherever
   * the outside faces away from the camera, the inside faces it (if it exists there).
   */
  const raster = (
    y0: number, z0: number, d0: number, r0: number,
    y1: number, z1: number, d1: number, r1: number,
    innerOk: boolean,
  ) => {
    const a0 = (maxY - (y0 * c - z0 * s)) * scale - 0.5;
    const a1 = (maxY - (y1 * c - z1 * s)) * scale - 0.5;
    let lo = a0, hi = a1;
    let ya = y0, za = z0, da = d0, ra = r0, yb = y1, zb = z1, db = d1, rb = r1;
    if (a0 > a1) {
      lo = a1; hi = a0;
      ya = y1; za = z1; da = d1; ra = r1; yb = y0; zb = z0; db = d0; rb = r0;
    }
    const k0 = Math.max(0, Math.ceil(lo));
    const k1 = Math.min(Hh - 1, Math.ceil(hi) - 1);
    if (k1 < k0) return;
    const span = hi - lo;
    for (let row = k0; row <= k1; row++) {
      const t = span > 1e-6 ? (row - lo) / span : 0;
      const y = ya + (yb - ya) * t;
      const z = za + (zb - za) * t;
      const dr = da + (db - da) * t;
      const r = ra + (rb - ra) * t;
      // Outside faces the camera when its normal (x/r, -dr, z/r) points toward (0, s, c).
      const facing = z * c - dr * s * r;
      let k: number;
      if (facing > 0) k = KIND_OUTER;
      else if (facing < 0 && innerOk) k = KIND_INNER;
      else continue;
      const dep = y * s + z * c;
      const idx = row * W + col;
      if (dep <= depth[idx]) continue;
      const midx = row * W + mcol;
      depth[idx] = depth[midx] = dep;
      gy[idx] = gy[midx] = y;
      gz[idx] = gz[midx] = z;
      gdr[idx] = gdr[midx] = dr;
      kind[idx] = kind[midx] = k;
    }
  };

  const emit = (
    y0: number, z0: number, d0: number, r0: number,
    y1: number, z1: number, d1: number, r1: number,
    inner: boolean,
  ) => {
    raster(y0, z0, d0, r0, y1, z1, d1, r1, inner); // front half
    raster(y0, -z0, d0, r0, y1, -z1, d1, r1, inner); // back half
  };

  for (col = Math.floor(W / 2); col < W; col++) {
    mcol = W - 1 - col;
    const ax = Math.abs(-halfW + (col + 0.5) / scale);
    if (ax >= prof.maxR) continue;

    let prevValid = false;
    let py = 0, pz = 0, pd = 0, pr = 0;
    for (let i = 0; i < n; i++) {
      const r = rs[i];
      const y = ys[i];
      const dr = drs[i];
      const valid = r > ax;
      const z = valid ? Math.sqrt(r * r - ax * ax) : 0;
      const inner = i - 1 >= iFloor;
      if (valid && prevValid) {
        emit(py, pz, pd, pr, y, z, dr, r, inner);
      } else if (valid !== prevValid && i > 0) {
        // The column crosses the silhouette between samples: close the gap at z = 0.
        const t = (ax - pr) / (r - pr);
        const yc = py + (y - py) * t;
        const dc = pd + (dr - pd) * t;
        if (valid) emit(yc, 0, dc, ax, y, z, dr, r, inner);
        else emit(py, pz, pd, pr, yc, 0, dc, ax, inner);
      }
      prevValid = valid;
      py = y; pz = z; pd = dr; pr = r;
    }

    // Inside floor: a flat disc, seen only through the opening.
    const rf = rs[iFloor];
    if (ax < rf && s > 0) {
      const zf = Math.sqrt(rf * rf - ax * ax);
      const yf = ys[iFloor];
      const aBack = (maxY - (yf * c + zf * s)) * scale - 0.5;
      const aFront = (maxY - (yf * c - zf * s)) * scale - 0.5;
      const k0 = Math.max(0, Math.ceil(aBack));
      const k1 = Math.min(Hh - 1, Math.ceil(aFront) - 1);
      for (let row = k0; row <= k1; row++) {
        const t = (row - aBack) / (aFront - aBack);
        const z = -zf + 2 * zf * t;
        const dep = yf * s + z * c;
        const idx = row * W + col;
        if (dep <= depth[idx]) continue;
        const midx = row * W + mcol;
        depth[idx] = depth[midx] = dep;
        gy[idx] = gy[midx] = yf;
        gz[idx] = gz[midx] = z;
        gdr[idx] = gdr[midx] = 0;
        kind[idx] = kind[midx] = KIND_FLOOR;
      }
    }
  }

  // Shading pass, once per covered pixel.
  const u = new Float32Array(size);
  const v = new Float32Array(size);
  const shade = new Float32Array(size);
  const spec = new Float32Array(size);
  const TWO_PI = Math.PI * 2;
  const innerSpan = Math.max(1, potH - yFloor);

  for (let row = 0; row < Hh; row++) {
    for (col = 0; col < W; col++) {
      const idx = row * W + col;
      const k = kind[idx];
      if (k === 0) continue;
      const x = -halfW + (col + 0.5) / scale;
      const z = gz[idx];
      const y = gy[idx];
      u[idx] = Math.atan2(x, z) / TWO_PI;
      v[idx] = y / potH;

      let nx = 0, ny = 1, nz = 0;
      if (k !== KIND_FLOOR) {
        const r = Math.sqrt(x * x + z * z) || 1;
        const sign = k === KIND_INNER ? -1 : 1;
        nx = (sign * x) / r;
        ny = -sign * gdr[idx];
        nz = (sign * z) / r;
        const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
        nx *= inv; ny *= inv; nz *= inv;
      }
      const nl = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
      const nl2 = Math.max(0, nx * L2[0] + ny * L2[1] + nz * L2[2]);
      const nv = Math.max(0, nx * V[0] + ny * V[1] + nz * V[2]);
      const nh = Math.max(0, nx * H[0] + ny * H[1] + nz * H[2]);

      let sh = 0.34 + 0.78 * nl + 0.18 * nl2;
      sh *= 0.72 + 0.28 * Math.sqrt(nv); // soft darkening toward the silhouette

      if (k === KIND_INNER) {
        const depthIn = Math.min(1, Math.max(0, (y - yFloor) / innerSpan));
        sh *= 0.35 + 0.6 * Math.pow(depthIn, 0.7);
      } else if (k === KIND_FLOOR) {
        sh *= 0.42;
      }

      shade[idx] = sh;
      const nh4 = nh * nh * nh * nh;
      const nh8 = nh4 * nh4;
      spec[idx] = k === KIND_OUTER ? nh8 * nh8 * nh8 * nh4 : 0.25 * nh8 * nh4;
    }
  }

  return {
    width: W,
    height: Hh,
    scale,
    left: -halfW,
    top: maxY,
    potHeight: potH,
    kind,
    u,
    v,
    shade,
    spec,
  };
}
