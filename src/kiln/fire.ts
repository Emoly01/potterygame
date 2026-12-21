import { GLAZES, glazeByCode, type FiredGlaze, type RGB } from '../glaze/glazes';
import type { LayerMap } from '../glaze/layers';
import { hash2, makeRng, mixSeed } from '../lib/random';
import { COMBOS, findCombo, type Combo } from './combos';
import type { KilnRoll } from './events';
import { Crackle, Fbm, NoiseField } from './noise';

/**
 * The kiln: turns raw layers into fired colour.
 *
 * Pure and deterministic. The same layers, clay, roll and seed always give the same
 * pixels, so a pot can be rebuilt from what's stored with it. It runs as a generator
 * that yields its progress every few rows, so the app can spread it over frames
 * while the kiln animation plays.
 *
 * Sizes are given for a 2048-wide texture and scaled to the actual width.
 */
export interface FireInput {
  layers: LayerMap;
  /** Unglazed clay, RGBA, same size as the layers. */
  clay: Uint8ClampedArray;
  roll: KilnRoll;
  seed: number;
  /** The inside of the pot: no drips or pinholes. */
  inside?: boolean;
}

export interface FireStats {
  /** Texels per top glaze code (after drips). */
  glazeTexels: Map<number, number>;
  /** Texels per combo id ('blend' for overlaps not in the table). */
  comboTexels: Map<string, number>;
  glazedTexels: number;
  totalTexels: number;
}

export interface FiredBuffers {
  width: number;
  height: number;
  /** RGBA. The alpha channel holds gloss (0 matte – 255 glassy), not transparency. */
  pixels: Uint8ClampedArray;
  /** RGBA emissive light: rgb colour, a = pulse phase. Null if nothing glows. */
  glow: Uint8ClampedArray | null;
  /** Opalescent shimmer strength per texel. Null if nothing shimmers. */
  shimmer: Uint8Array | null;
  stats: FireStats;
}

/**
 * Bump whenever a change here would fire an old recipe differently: the shelf's
 * cached thumbnails are keyed on it, so they get re-fired rather than going stale.
 */
export const FIRE_VERSION = 1;

const ROWS_PER_YIELD = 24;
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/** Per-texel working values shared by the colour helpers (avoids allocations). */
const px = { r: 0, g: 0, b: 0, gloss: 0, glow: 0, glowR: 0, glowG: 0, glowB: 0, phase: 0, shimmer: 0 };

export function* fireLayers(input: FireInput): Generator<number, FiredBuffers> {
  const { layers, clay, roll, seed, inside = false } = input;
  const W = layers.width;
  const H = layers.height;
  const N = W * H;
  const k = W / 2048; // texel scale relative to the full-size texture
  const rng = makeRng(mixSeed(seed, inside ? 0x696e : 0x6f7574));

  // ---- 1. Drips: glaze runs down past the lower edge of each glazed zone. ----
  const top = layers.top.slice();
  const under = layers.under.slice();
  const thick = new Uint8Array(N);
  if (roll.events.drips && !inside) applyDrips(layers, top, under, thick, rng, k);
  yield 0.05;

  // ---- 2. Thinness: glaze is thinner near the edges of a glazed zone and at the lip. ----
  const thin = thinness(top, W, H, Math.max(2, Math.round(7 * k)));
  yield 0.12;

  // ---- 3. Noise for the glazes' character. Seeded, so it replays exactly. ----
  const s = (salt: number) => mixSeed(seed, salt);
  const fbm = new Fbm(W, H, [180 * k, 70 * k, 26 * k, 9 * k].map((c) => Math.max(2, c)), s(1));
  const streak = new NoiseField(W, H, Math.max(1, 2.5 * k), Math.max(4, 70 * k), s(2));
  const fine = new NoiseField(W, H, Math.max(1, 3 * k), Math.max(1, 3 * k), s(3));
  const flame = new NoiseField(W, H, Math.max(2, 10 * k), Math.max(4, 34 * k), s(4));
  const whisper = new Fbm(W, H, [220 * k, 90 * k].map((c) => Math.max(3, c)), s(5));
  const emberCracks = new Crackle(W, Math.max(6, 34 * k), s(6));
  const fineCracks = new Crackle(W, Math.max(4, 15 * k), s(7));

  // Fired look per glaze code, after any rare rolls (Copper Red → Oxblood).
  const fired: (FiredGlaze | null)[] = [null, ...GLAZES.map((g) => (g.rare && roll.rare.includes(g.id) ? g.rare : g.fired))];
  // Combo per top/under pair, looked up once.
  const G = GLAZES.length + 1;
  const combos: (Combo | undefined)[] = new Array(G * G);
  for (let t = 1; t < G; t++) {
    for (let u = 1; u < G; u++) {
      if (t !== u) combos[t * G + u] = findCombo(GLAZES[t - 1].id, GLAZES[u - 1].id);
    }
  }

  // Average clay brightness, for celadon letting the throwing rings show through.
  let clayAvg = 0;
  for (let i = 0; i < N; i += 97) clayAvg += clay[i * 4] + clay[i * 4 + 1] + clay[i * 4 + 2];
  clayAvg /= Math.ceil(N / 97) * 3;

  const pixels = new Uint8ClampedArray(N * 4);
  const needGlow = hasGlow(top, under, roll);
  const needShimmer = hasShimmer(top, under);
  const glow = needGlow ? new Uint8ClampedArray(N * 4) : null;
  const shimmer = needShimmer ? new Uint8Array(N) : null;

  const glazeTexels = new Map<number, number>();
  const comboTexels = new Map<string, number>();
  let glazedTexels = 0;

  // ---- 4. Colour, texel by texel. ----
  for (let y = 0; y < H; y++) {
    const v = 1 - (y + 0.5) / H;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const o = i * 4;
      const t = top[i];
      const un = under[i];
      const th = thin[i];
      const n = fbm.sample(x, y);
      const f = fine.sample(x, y);
      const st = streak.sample(x, y);
      const clayL = (clay[o] + clay[o + 1] + clay[o + 2]) / 3 / clayAvg;

      px.glow = 0;
      px.shimmer = 0;
      if (t === 0) {
        // Bare clay fires darker and redder.
        px.r = clay[o] * 0.86;
        px.g = clay[o + 1] * 0.72;
        px.b = clay[o + 2] * 0.68;
        px.gloss = 0.04;
      } else {
        glazedTexels++;
        glazeTexels.set(t, (glazeTexels.get(t) ?? 0) + 1);
        const combo = un ? combos[t * G + un] : undefined;
        if (un) {
          const key = combo ? combo.id : 'blend';
          comboTexels.set(key, (comboTexels.get(key) ?? 0) + 1);
        }
        if (combo) {
          comboColour(combo, un, fired, x, y, th, n, f, st, clayL, clay, o, flame, emberCracks, k);
        } else if (un) {
          // Not in the table: a variegated blend of the two fired colours.
          glazeColour(fired[un]!, x, y, th, n, f, st, clayL, clay, o, emberCracks, k);
          const r2 = px.r, g2 = px.g, b2 = px.b, gl2 = px.gloss;
          glazeColour(fired[t]!, x, y, th, n, f, st, clayL, clay, o, emberCracks, k);
          const m = clamp01(0.42 + (n - 0.5) * 1.2 + (st - 0.5) * 0.3);
          px.r += (r2 - px.r) * m;
          px.g += (g2 - px.g) * m;
          px.b += (b2 - px.b) * m;
          px.gloss = (px.gloss + gl2) / 2;
        } else {
          glazeColour(fired[t]!, x, y, th, n, f, st, clayL, clay, o, emberCracks, k);
        }
        if (thick[i]) {
          // A drip is a thick run of glaze: deeper and glassier.
          px.r *= 0.84;
          px.g *= 0.84;
          px.b *= 0.84;
          px.gloss = Math.min(1, px.gloss + 0.15);
        }
        if (roll.events.crackle && fired[t]!.style !== 'ember') {
          const w = 0.6 + 0.6 * k;
          const d = fineCracks.edge(x, y);
          if (d < w) {
            const dark = 0.5 + 0.5 * (d / w);
            px.r *= dark;
            px.g *= dark;
            px.b *= dark;
          }
        }
      }

      if (roll.curse) curse(roll.curse, t !== 0, x, y, v, th, n, f, whisper);

      pixels[o] = px.r;
      pixels[o + 1] = px.g;
      pixels[o + 2] = px.b;
      pixels[o + 3] = px.gloss * 255;
      if (glow && px.glow > 0) {
        glow[o] = px.glowR * px.glow;
        glow[o + 1] = px.glowG * px.glow;
        glow[o + 2] = px.glowB * px.glow;
        glow[o + 3] = px.phase * 255;
      }
      if (shimmer) shimmer[i] = px.shimmer * 255;
    }
    if (y % ROWS_PER_YIELD === 0) yield 0.12 + 0.83 * (y / H);
  }

  // ---- 5. Spots: iron speckle and pinholes. ----
  if (roll.events.speckle) speckle(pixels, W, H, rng, k);
  if (roll.events.pinholes && !inside) pinholes(pixels, top, W, H, rng, k);
  yield 1;

  return { width: W, height: H, pixels, glow, shimmer, stats: { glazeTexels, comboTexels, glazedTexels, totalTexels: N } };
}

/** Runs the whole firing at once (tests, tools). */
export function fireLayersSync(input: FireInput): FiredBuffers {
  const gen = fireLayers(input);
  for (;;) {
    const r = gen.next();
    if (r.done) return r.value;
  }
}

// ---------------------------------------------------------------------------

function hasGlow(top: Uint8Array, under: Uint8Array, roll: KilnRoll): boolean {
  if (roll.curse === 'glow' || roll.curse === 'whispering') return true;
  const glowing = new Set<number>();
  GLAZES.forEach((g, i) => g.fired.style === 'ember' && glowing.add(i + 1));
  for (let i = 0; i < top.length; i += 7) if (glowing.has(top[i]) || glowing.has(under[i])) return true;
  return false;
}

function hasShimmer(top: Uint8Array, under: Uint8Array): boolean {
  const opal = new Set<number>();
  GLAZES.forEach((g, i) => g.fired.style === 'opal' && opal.add(i + 1));
  for (let i = 0; i < top.length; i += 7) if (opal.has(top[i]) || opal.has(under[i])) return true;
  return false;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const setMix = (a: RGB, b: RGB, t: number) => {
  px.r = lerp(a.r, b.r, t);
  px.g = lerp(a.g, b.g, t);
  px.b = lerp(a.b, b.b, t);
};
const scale = (k: number) => {
  px.r *= k;
  px.g *= k;
  px.b *= k;
};
const toward = (c: RGB, t: number) => {
  px.r = lerp(px.r, c.r, t);
  px.g = lerp(px.g, c.g, t);
  px.b = lerp(px.b, c.b, t);
};

const IRON: RGB = { r: 112, g: 62, b: 34 };
const EMBER_HALO: RGB = { r: 88, g: 30, b: 14 };
const MILK: RGB = { r: 234, g: 232, b: 242 };

/** Fired colour of a single glaze at one texel, into px. */
function glazeColour(
  gz: FiredGlaze,
  x: number,
  y: number,
  th: number,
  n: number,
  f: number,
  st: number,
  clayL: number,
  clay: Uint8ClampedArray,
  o: number,
  cracks: Crackle,
  k: number,
): void {
  px.gloss = gz.gloss;
  switch (gz.style) {
    case 'variegated':
      setMix(gz.a, gz.b, clamp01(th * 1.5 + (n - 0.5) * 0.9));
      scale(0.84 + 0.3 * n);
      return;
    case 'breaking':
      setMix(gz.a, gz.b, smooth(0.12, 0.55, th + (n - 0.5) * 0.3));
      scale(0.88 + 0.24 * n);
      return;
    case 'rustThin': {
      setMix(gz.a, gz.b, smooth(0.08, 0.45, th + (st - 0.5) * 0.35));
      // Hare's fur: fine rusty streaks running down the glaze.
      const fur = Math.min(1, Math.max(0, st - 0.6) * 1.6);
      px.r = lerp(px.r, gz.b.r * 0.7, fur);
      px.g = lerp(px.g, gz.b.g * 0.7, fur);
      px.b = lerp(px.b, gz.b.b * 0.7, fur);
      return;
    }
    case 'translucent': {
      // Tinted glass: brighter where the clay ridges catch the light, deeper where it pools.
      const lift = 0.5 + 0.62 * clayL;
      px.r = gz.a.r * lift;
      px.g = gz.a.g * lift;
      px.b = gz.a.b * lift;
      toward(gz.b, (1 - n) * 0.4);
      px.r = lerp(px.r, clay[o] * 0.9, th * 0.45);
      px.g = lerp(px.g, clay[o + 1] * 0.8, th * 0.45);
      px.b = lerp(px.b, clay[o + 2] * 0.75, th * 0.45);
      return;
    }
    case 'shino': {
      setMix(gz.a, gz.b, smooth(0.38, 0.82, n * 0.75 + th * 0.8 + (f - 0.5) * 0.2));
      // Iron speckles that come up through the glaze.
      if (hash2(x >> 1, y >> 1, 0x5112) < 0.012) toward(IRON, 0.75);
      return;
    }
    case 'opal':
      setMix(gz.a, gz.b, smooth(0.3, 0.75, n));
      px.shimmer = Math.max(px.shimmer, 0.45 + 0.55 * f);
      return;
    case 'ember': {
      px.r = gz.a.r;
      px.g = gz.a.g;
      px.b = gz.a.b;
      const w = 2.2 * Math.max(0.5, k);
      const d = cracks.edge(x, y);
      if (d < w * 2) toward(EMBER_HALO, 1 - d / (w * 2));
      if (d < w) {
        const id = cracks.lastId;
        const heat = (1 - d / w) * (0.55 + 0.45 * hash2(id, 3, 77));
        px.glow = heat;
        px.glowR = gz.b.r;
        px.glowG = gz.b.g;
        px.glowB = gz.b.b;
        px.phase = hash2(id, 9, 13);
        toward(gz.b, heat * 0.8);
      }
      return;
    }
  }
}

/** Fired colour where a combo from the table applies, into px. */
function comboColour(
  c: Combo,
  underCode: number,
  fired: (FiredGlaze | null)[],
  x: number,
  y: number,
  th: number,
  n: number,
  f: number,
  st: number,
  clayL: number,
  clay: Uint8ClampedArray,
  o: number,
  flame: NoiseField,
  cracks: Crackle,
  k: number,
): void {
  px.gloss = c.gloss;
  switch (c.style) {
    case 'streaks':
      setMix(c.a, c.b, smooth(0.32, 0.7, st * 0.8 + n * 0.45 - 0.1));
      return;
    case 'mottle':
      setMix(c.a, c.b, smooth(0.35, 0.65, n + (f - 0.5) * 0.25));
      return;
    case 'flames': {
      // Tongues of fire licking upward through black.
      const fl = flame.sample(x + (n - 0.5) * 30 * k, y);
      const kk = smooth(0.5, 0.62, fl * 0.75 + st * 0.3 + (1 - th) * 0.05);
      setMix(c.a, c.b, kk);
      if (kk > 0.3) {
        px.glow = kk * 0.35;
        px.glowR = c.b.r;
        px.glowG = c.b.g;
        px.glowB = c.b.b;
        px.phase = n;
      }
      return;
    }
    case 'opalOver': {
      // Moonstone over anything: that glaze, milkier, with a shimmer.
      glazeColour(fired[underCode]!, x, y, th, n, f, st, clayL, clay, o, cracks, k);
      toward(MILK, 0.22);
      px.gloss = Math.max(px.gloss, c.gloss);
      px.shimmer = 0.4 + 0.6 * f;
      return;
    }
  }
}

const CURSE_GLOW: RGB = { r: 90, g: 255, b: 160 };
const WHISPER: RGB = { r: 150, g: 90, b: 255 };
const FROST: RGB = { r: 226, g: 238, b: 255 };

/** What the crow left behind, into px. */
function curse(kind: 'glow' | 'whispering' | 'cold', glazed: boolean, x: number, y: number, v: number, th: number, n: number, f: number, whisper: Fbm): void {
  switch (kind) {
    case 'glow': {
      // A sickly inner light that breathes, strongest where the noise pools.
      const g = (glazed ? 0.34 : 0.2) + 0.45 * n * n;
      if (g > px.glow) {
        px.glow = g;
        px.glowR = CURSE_GLOW.r;
        px.glowG = CURSE_GLOW.g;
        px.glowB = CURSE_GLOW.b;
        px.phase = 0.2;
      }
      return;
    }
    case 'whispering': {
      // Smoky script just under the surface.
      const w = Math.abs(whisper.sample(x, y) * 2 - 1);
      if (w < 0.04) {
        const s = 1 - w / 0.04;
        scale(1 - 0.5 * s);
        if (s * 0.5 > px.glow) {
          px.glow = s * 0.5;
          px.glowR = WHISPER.r;
          px.glowG = WHISPER.g;
          px.glowB = WHISPER.b;
          px.phase = n;
        }
      }
      return;
    }
    case 'cold': {
      // Blue to the bone, with rime creeping down from the lip.
      px.r *= 0.84;
      px.g *= 0.93;
      px.b = Math.min(255, px.b * 1.08 + 8);
      const frost = smooth(0.8, 1.0, v + (f - 0.5) * 0.3 + th * 0.25 - (1 - n) * 0.1);
      if (frost > 0) {
        toward(FROST, frost * (0.45 + 0.55 * f));
        px.gloss *= 1 - frost * 0.9;
      }
      return;
    }
  }
}

/** Extends each glazed zone's lower edge into drips, in place on top/under. */
function applyDrips(
  layers: LayerMap,
  top: Uint8Array,
  under: Uint8Array,
  thick: Uint8Array,
  rng: () => number,
  k: number,
): void {
  const W = layers.width;
  const H = layers.height;
  const src = layers.top;
  const len = new Float32Array(W);
  // A general sag everywhere, plus fingers.
  for (let x = 0; x < W; x++) len[x] = (2 + 2 * Math.sin((x / W) * Math.PI * 2 * 9 + rng())) * k + 1;
  const count = 70;
  for (let d = 0; d < count; d++) {
    const cx = rng() * W;
    const hw = (1.5 + rng() * 4.5) * Math.max(k, 0.5);
    const L = (12 + rng() * rng() * 90) * k;
    for (let dx = -Math.ceil(hw); dx <= Math.ceil(hw); dx++) {
      const q = 1 - (dx / hw) ** 2;
      if (q <= 0) continue;
      const x = ((Math.round(cx) + dx) % W + W) % W;
      len[x] = Math.max(len[x], L * Math.sqrt(q));
    }
  }
  for (let x = 0; x < W; x++) {
    const L = Math.round(len[x]);
    for (let y = 0; y < H - 1; y++) {
      const code = src[y * W + x];
      if (code === 0 || src[(y + 1) * W + x] === code) continue;
      for (let j = 1; j <= L && y + j < H; j++) {
        const i = (y + j) * W + x;
        if (top[i] === code) continue;
        if (top[i] !== 0) under[i] = top[i];
        top[i] = code;
        thick[i] = 1;
      }
    }
  }
}

/** 0 deep inside a glazed zone, rising toward 1 at its edges and at the lip. */
function thinness(top: Uint8Array, W: number, H: number, R: number): Float32Array {
  const N = W * H;
  const a = new Float32Array(N);
  for (let i = 0; i < N; i++) a[i] = top[i] ? 1 : 0;
  const b = new Float32Array(N);
  const span = 2 * R + 1;
  // Horizontal box blur (wraps round the pot).
  for (let y = 0; y < H; y++) {
    const row = y * W;
    let sum = 0;
    for (let dx = -R; dx <= R; dx++) sum += a[row + ((dx % W) + W) % W];
    for (let x = 0; x < W; x++) {
      b[row + x] = sum / span;
      sum += a[row + ((x + R + 1) % W)] - a[row + ((x - R) % W + W) % W];
    }
  }
  // Vertical box blur (clamped at foot and lip).
  for (let x = 0; x < W; x++) {
    let sum = 0;
    for (let dy = -R; dy <= R; dy++) sum += b[Math.min(H - 1, Math.max(0, dy)) * W + x];
    for (let y = 0; y < H; y++) {
      a[y * W + x] = sum / span;
      sum += b[Math.min(H - 1, y + R + 1) * W + x] - b[Math.max(0, y - R) * W + x];
    }
  }
  const lipRows = Math.max(2, Math.round(H * 0.025));
  for (let y = 0; y < H; y++) {
    const lip = y < lipRows ? 1 - y / lipRows : 0;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      a[i] = Math.max(clamp01((1 - a[i]) * 2), lip);
    }
  }
  return a;
}

/** Iron spots with a rusty halo, scattered over everything. */
function speckle(pixels: Uint8ClampedArray, W: number, H: number, rng: () => number, k: number): void {
  const count = Math.max(1, Math.round(1700 * k * k));
  for (let s = 0; s < count; s++) {
    const cx = rng() * W;
    const cy = rng() * H;
    const r = (0.8 + rng() * rng() * 2.4) * Math.max(0.6, k);
    stamp(pixels, W, H, cx, cy, r * 1.9, (d) => (d < r ? [78, 44, 26, 0.85 * (1 - (d / r) * 0.4)] : [150, 82, 40, 0.25 * (1 - (d - r) / (r * 0.9))]));
  }
}

/** A few small pits where gas escaped: dark centre, pale rim. Only in glaze. */
function pinholes(pixels: Uint8ClampedArray, top: Uint8Array, W: number, H: number, rng: () => number, k: number): void {
  const count = 8 + Math.floor(rng() * 14);
  for (let p = 0; p < count; p++) {
    // Look for a glazed spot (a few tries).
    for (let tries = 0; tries < 20; tries++) {
      const cx = rng() * W;
      const cy = rng() * H;
      if (!top[Math.floor(cy) * W + Math.floor(cx)]) continue;
      const r = (1.3 + rng() * 1.2) * Math.max(0.6, k);
      stamp(pixels, W, H, cx, cy, r * 1.7, (d) => (d < r ? [36, 26, 22, 0.9] : [255, 245, 230, 0.3 * (1 - (d - r) / (r * 0.7))]));
      break;
    }
  }
}

/** Blends a small round mark into the pixels; paint(d) returns [r, g, b, alpha] at distance d. */
function stamp(
  pixels: Uint8ClampedArray,
  W: number,
  H: number,
  cx: number,
  cy: number,
  R: number,
  paint: (d: number) => [number, number, number, number],
): void {
  for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++) {
    if (y < 0 || y >= H) continue;
    for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d > R) continue;
      const [r, g, b, a] = paint(d);
      if (a <= 0) continue;
      const o = (y * W + (((x % W) + W) % W)) * 4;
      pixels[o] += (r - pixels[o]) * a;
      pixels[o + 1] += (g - pixels[o + 1]) * a;
      pixels[o + 2] += (b - pixels[o + 2]) * a;
    }
  }
}

/** The glaze covering the most of the pot (by top layer), and any combos found. */
export function describeFiring(stats: FireStats, minShare = 0.004) {
  let dominant: number | null = null;
  let best = 0;
  for (const [code, n] of stats.glazeTexels) {
    if (n > best) {
      best = n;
      dominant = code;
    }
  }
  const combos = COMBOS.filter((c) => (stats.comboTexels.get(c.id) ?? 0) / stats.totalTexels >= minShare);
  // A combo that covers more than the dominant single glaze names the pot.
  const bigCombo = combos.find((c) => (stats.comboTexels.get(c.id) ?? 0) > best * 0.6 && c.style !== 'opalOver');
  return {
    dominant: dominant ? glazeByCode(dominant)!.id : null,
    combos,
    namingCombo: bigCombo ?? null,
    glazedShare: stats.glazedTexels / stats.totalTexels,
  };
}
