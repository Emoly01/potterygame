import { hash2, makeRng } from '../lib/random';

/**
 * Value noise on a texel grid, tiled in x so it has no seam where u wraps.
 * The lattice is precomputed, so a sample is four lookups and a blend.
 */
export class NoiseField {
  private readonly lattice: Float32Array;
  private readonly nx: number;
  private readonly ny: number;

  /**
   * @param width texture width (the noise repeats exactly once across it)
   * @param height texture height
   * @param cellX, cellY lattice spacing in texels (stretch one for streaks)
   */
  constructor(
    width: number,
    height: number,
    private readonly cellX: number,
    private readonly cellY: number,
    seed: number,
  ) {
    this.nx = Math.max(1, Math.round(width / cellX));
    this.cellX = width / this.nx; // adjust so it tiles exactly
    this.ny = Math.ceil(height / cellY) + 2;
    this.lattice = new Float32Array(this.nx * this.ny);
    const rng = makeRng(seed);
    for (let i = 0; i < this.lattice.length; i++) this.lattice[i] = rng();
  }

  /** 0..1 */
  sample(x: number, y: number): number {
    const fx = x / this.cellX;
    const fy = y / this.cellY;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    let tx = fx - ix;
    let ty = fy - iy;
    tx = tx * tx * (3 - 2 * tx);
    ty = ty * ty * (3 - 2 * ty);
    const nx = this.nx;
    const x0 = ((ix % nx) + nx) % nx;
    const x1 = (x0 + 1) % nx;
    const y0 = Math.min(this.ny - 1, Math.max(0, iy));
    const y1 = Math.min(this.ny - 1, y0 + 1);
    const L = this.lattice;
    const a = L[y0 * nx + x0];
    const b = L[y0 * nx + x1];
    const c = L[y1 * nx + x0];
    const d = L[y1 * nx + x1];
    return a + (b - a) * tx + (c - a + (a - b - c + d) * tx) * ty;
  }
}

/** A few octaves of NoiseField summed: soft, natural variation, 0..1. */
export class Fbm {
  private readonly fields: NoiseField[];
  private readonly weights: number[];

  constructor(width: number, height: number, cells: number[], seed: number) {
    this.fields = cells.map((c, i) => new NoiseField(width, height, c, c, seed + i * 7919));
    const w = cells.map((_, i) => 1 / (i + 1.4));
    const total = w.reduce((s, x) => s + x, 0);
    this.weights = w.map((x) => x / total);
  }

  sample(x: number, y: number): number {
    let v = 0;
    for (let i = 0; i < this.fields.length; i++) v += this.fields[i].sample(x, y) * this.weights[i];
    return v;
  }
}

/**
 * Crackle: a jittered-grid Voronoi pattern. edge() is small along the cracks.
 * Tiles in x when the cell size divides the width.
 */
export class Crackle {
  private readonly nx: number;
  private readonly cell: number;

  constructor(
    width: number,
    cell: number,
    private readonly seed: number,
  ) {
    this.nx = Math.max(1, Math.round(width / cell));
    this.cell = width / this.nx;
  }

  /** Cell id of the last edge() call (no allocation per texel). */
  lastId = 0;

  /** Distance-to-crack measure (d2 - d1, in texels). Sets lastId to the cell. */
  edge(x: number, y: number): number {
    const c = this.cell;
    const cx = Math.floor(x / c);
    const cy = Math.floor(y / c);
    let d1 = Infinity;
    let d2 = Infinity;
    let id = 0;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const gx = cx + ox;
        const gy = cy + oy;
        const wx = ((gx % this.nx) + this.nx) % this.nx;
        const px = (gx + 0.15 + 0.7 * hash2(wx, gy, this.seed)) * c;
        const py = (gy + 0.15 + 0.7 * hash2(wx, gy, this.seed ^ 0x5bd1e995)) * c;
        const dx = px - x;
        const dy = py - y;
        const dd = dx * dx + dy * dy;
        if (dd < d1) {
          d2 = d1;
          d1 = dd;
          id = wx * 7349 + gy;
        } else if (dd < d2) d2 = dd;
      }
    }
    this.lastId = id;
    return Math.sqrt(d2) - Math.sqrt(d1);
  }
}
