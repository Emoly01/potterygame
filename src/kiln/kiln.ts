import { bareClay, layersFor, type GlazeSurface } from '../glaze/surface';
import type { LayerMap } from '../glaze/layers';
import type { PresetId } from '../pot/presets';
import type { Throwing } from '../pot/rings';
import { SurfaceTexture } from '../pot/texture';
import type { Decoration } from '../glaze/decorations';
import { rollKiln, type KilnRoll } from './events';
import { fireLayers, type FiredBuffers } from './fire';
import { rollFromResult, summariseFiring, type KilnResult } from './result';

export interface FiredTextures {
  outer: SurfaceTexture;
  inner: SurfaceTexture;
}

export interface Firing {
  result: KilnResult;
  textures: FiredTextures;
}

/** Plain texture data, as fired (or shrunk for the shelf). No DOM needed. */
export interface TexBuffers {
  width: number;
  height: number;
  /** RGBA; alpha is gloss. */
  pixels: Uint8ClampedArray;
  glow: Uint8ClampedArray | null;
  shimmer: Uint8Array | null;
}

/** Runs a generator in short slices between frames, so animations stay smooth. */
async function runSliced<T>(gen: Generator<number, T>, signal: AbortSignal, onProgress?: (p: number) => void, budgetMs = 8): Promise<T> {
  for (;;) {
    if (signal.aborted) throw new DOMException('Firing cancelled', 'AbortError');
    const start = performance.now();
    let r = gen.next();
    while (!r.done && performance.now() - start < budgetMs) r = gen.next();
    if (r.done) return r.value;
    onProgress?.(r.value);
    await new Promise((res) => setTimeout(res, 0));
  }
}

export function toTexture(b: TexBuffers): SurfaceTexture {
  const tex = new SurfaceTexture(b.width, b.height);
  tex.pixels.data.set(b.pixels);
  tex.glow = b.glow;
  tex.shimmer = b.shimmer;
  tex.touch();
  return tex;
}

export function fromTexture(t: SurfaceTexture): TexBuffers {
  return { width: t.width, height: t.height, pixels: t.pixels.data, glow: t.glow, shimmer: t.shimmer };
}

interface FireJob {
  layers: LayerMap;
  innerLayers: LayerMap;
  base: Uint8ClampedArray;
  innerBase: Uint8ClampedArray;
  roll: KilnRoll;
  seed: number;
  signal: AbortSignal;
  onProgress?: (p: number) => void;
}

/** Bakes the outside and the inside. Deterministic: the same job always fires the same. */
async function fireBoth(job: FireJob): Promise<{ outer: FiredBuffers; inner: FiredBuffers }> {
  const outer = await runSliced(
    fireLayers({ layers: job.layers, clay: job.base, roll: job.roll, seed: job.seed }),
    job.signal,
    (p) => job.onProgress?.(p * 0.9),
  );
  const inner = await runSliced(
    fireLayers({ layers: job.innerLayers, clay: job.innerBase, roll: job.roll, seed: job.seed, inside: true }),
    job.signal,
    (p) => job.onProgress?.(0.9 + p * 0.1),
  );
  job.onProgress?.(1);
  return { outer, inner };
}

export interface FireOptions {
  seed: number;
  shape: PresetId;
  shaped: boolean;
  /** Deep rings or glass-smooth walls, for the name. */
  throwing?: Throwing;
  /** Test switches from ?kiln=…, e.g. "crackle,drips,crow:cold,rare". */
  force?: string;
  signal: AbortSignal;
  onProgress?: (p: number) => void;
}

/** Fires the pot: rolls the kiln, bakes both textures, and names the result. */
export async function firePot(surface: GlazeSurface, opts: FireOptions): Promise<Firing> {
  const glazes = [...new Set(surface.decorations.map((d) => d.glaze))];
  const roll = rollKiln(opts.seed, glazes, opts.force);
  const { outer, inner } = await fireBoth({
    layers: surface.layers,
    innerLayers: surface.innerLayers,
    base: surface.base,
    innerBase: surface.innerBase,
    roll,
    seed: opts.seed,
    signal: opts.signal,
    onProgress: opts.onProgress,
  });
  const result = summariseFiring(opts.seed, roll, outer.stats, opts.shape, opts.shaped, opts.throwing ?? null);
  return { result, textures: { outer: toTexture(outer), inner: toTexture(inner) } };
}

/** What a shelved pot remembers of its firing: enough to bake it again, exactly. */
export interface Recipe {
  decorations: readonly Decoration[];
  result: KilnResult;
}

/** Fires a stored pot again from its recipe, without re-rolling anything. */
export async function refire(
  recipe: Recipe,
  signal: AbortSignal,
  onProgress?: (p: number) => void,
): Promise<{ outer: TexBuffers; inner: TexBuffers }> {
  const { layers, innerLayers } = layersFor(recipe.decorations);
  const { base, innerBase } = bareClay();
  return fireBoth({
    layers,
    innerLayers,
    base,
    innerBase,
    roll: rollFromResult(recipe.result),
    seed: recipe.result.seed,
    signal,
    onProgress,
  });
}
