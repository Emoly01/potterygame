import type { GlazeSurface } from '../glaze/surface';
import type { PresetId } from '../pot/presets';
import { SurfaceTexture } from '../pot/texture';
import { rollKiln } from './events';
import { fireLayers, type FiredBuffers } from './fire';
import { summariseFiring, type KilnResult } from './result';

export interface FiredTextures {
  outer: SurfaceTexture;
  inner: SurfaceTexture;
}

export interface Firing {
  result: KilnResult;
  textures: FiredTextures;
}

/** Runs a generator in short slices between frames, so animations stay smooth. */
async function runSliced<T>(gen: Generator<number, T>, signal: AbortSignal, onProgress?: (p: number) => void, budgetMs = 8): Promise<T> {
  for (;;) {
    const start = performance.now();
    let r = gen.next();
    while (!r.done && performance.now() - start < budgetMs) r = gen.next();
    if (r.done) return r.value;
    onProgress?.(r.value);
    await new Promise((res) => setTimeout(res, 0));
    if (signal.aborted) throw new DOMException('Firing cancelled', 'AbortError');
  }
}

function toTexture(b: FiredBuffers): SurfaceTexture {
  const tex = new SurfaceTexture(b.width, b.height);
  tex.pixels.data.set(b.pixels);
  tex.glow = b.glow;
  tex.shimmer = b.shimmer;
  tex.touch();
  return tex;
}

export interface FireOptions {
  seed: number;
  shape: PresetId;
  shaped: boolean;
  /** Test switches from ?kiln=…, e.g. "crackle,drips,crow:cold,rare". */
  force?: string;
  signal: AbortSignal;
  onProgress?: (p: number) => void;
}

/** Fires the pot: rolls the kiln, bakes both textures, and names the result. */
export async function firePot(surface: GlazeSurface, opts: FireOptions): Promise<Firing> {
  const glazes = [...new Set(surface.decorations.map((d) => d.glaze))];
  const roll = rollKiln(opts.seed, glazes, opts.force);
  const outer = await runSliced(
    fireLayers({ layers: surface.layers, clay: surface.base, roll, seed: opts.seed }),
    opts.signal,
    (p) => opts.onProgress?.(p * 0.9),
  );
  const inner = await runSliced(
    fireLayers({ layers: surface.innerLayers, clay: surface.innerBase, roll, seed: opts.seed, inside: true }),
    opts.signal,
    (p) => opts.onProgress?.(0.9 + p * 0.1),
  );
  opts.onProgress?.(1);
  const result = summariseFiring(opts.seed, roll, outer.stats, opts.shape, opts.shaped);
  return { result, textures: { outer: toTexture(outer), inner: toTexture(inner) } };
}
