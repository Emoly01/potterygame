import { describe, expect, it } from 'vitest';
import type { Dip } from '../glaze/decorations';
import { glazeCode, type GlazeId } from '../glaze/glazes';
import { LayerMap, replayRows, type MaskProvider } from '../glaze/layers';
import { fillBareClay } from '../pot/texture';
import { findCombo } from './combos';
import { KILN_ODDS, rollKiln } from './events';
import { fireLayersSync } from './fire';
import { summariseFiring } from './result';
import { CURSED } from './names';

const W = 256;
const H = 128;
const solid: MaskProvider = (_s, w, h) => ({ w, h, data: new Uint8Array(w * h).fill(1) });
const dip = (glaze: GlazeId, v: number): Dip => ({ kind: 'dip', glaze, u: 0, v, tilt: 0, seed: 5 });

function potWith(...dips: Dip[]) {
  const layers = new LayerMap(W, H);
  replayRows(layers, dips, 0, H - 1, solid);
  const clay = new Uint8ClampedArray(W * H * 4);
  fillBareClay(clay, W, H);
  return { layers, clay };
}

describe('kiln rolls', () => {
  it('are reproducible from the seed', () => {
    expect(rollKiln(1234, ['soot'])).toEqual(rollKiln(1234, ['soot']));
  });

  it('come out roughly at the configured odds', () => {
    let drips = 0;
    let crow = 0;
    for (let s = 1; s <= 4000; s++) {
      const r = rollKiln(s, []);
      if (r.events.drips) drips++;
      if (r.curse) crow++;
    }
    expect(drips / 4000).toBeCloseTo(KILN_ODDS.drips, 1);
    expect(crow / 4000).toBeLessThan(0.06);
    expect(crow).toBeGreaterThan(0);
  });

  it('can be forced for testing', () => {
    const r = rollKiln(1, ['chalkPink'], 'crackle,crow:cold,rare');
    expect(r.events.crackle).toBe(true);
    expect(r.curse).toBe('cold');
    expect(r.rare).toEqual(['chalkPink']);
  });
});

describe('firing', () => {
  it('gives identical pixels for the same seed, and different ones for another', () => {
    const { layers, clay } = potWith(dip('ashBlue', 0.4), dip('mud', 0.7));
    const roll = rollKiln(77, ['ashBlue', 'mud'], 'crackle,speckle,drips');
    const a = fireLayersSync({ layers, clay, roll, seed: 77 });
    const b = fireLayersSync({ layers, clay, roll, seed: 77 });
    const c = fireLayersSync({ layers, clay, roll, seed: 78 });
    expect(a.pixels).toEqual(b.pixels);
    expect(a.pixels).not.toEqual(c.pixels);
  });

  it('turns raw glazes into their fired colours', () => {
    const { layers, clay } = potWith(dip('ashBlue', 0.3));
    const out = fireLayersSync({ layers, clay, roll: rollKiln(3, [], ''), seed: 3 });
    // Middle of the dipped zone, away from edges: cobalt is blue.
    const o = (Math.round(H * 0.4) * W + W / 2) * 4;
    expect(out.pixels[o + 2]).toBeGreaterThan(out.pixels[o] * 1.5);
    expect(out.pixels[o + 3]).toBeGreaterThan(200); // glossy
  });

  it('finds combos where glazes overlap, and counts them', () => {
    const { layers, clay } = potWith(dip('mud', 0.2), dip('ashBlue', 0.5));
    const out = fireLayersSync({ layers, clay, roll: rollKiln(3, [], ''), seed: 3 });
    expect(out.stats.comboTexels.get('midnightOil')).toBeGreaterThan(0);
  });

  it('only Ember (and curses) make anything glow', () => {
    const plain = potWith(dip('oatmeal', 0.3));
    expect(fireLayersSync({ ...plain, roll: rollKiln(1, [], ''), seed: 1 }).glow).toBeNull();
    const ember = potWith(dip('soot', 0.3));
    const out = fireLayersSync({ ...ember, roll: rollKiln(1, [], ''), seed: 1 });
    expect(out.glow).not.toBeNull();
    expect(out.glow!.some((x) => x > 0)).toBe(true);
  });

  it('drips carry glaze below the dip line', () => {
    const { layers, clay } = potWith(dip('soot', 0.5));
    const dry = fireLayersSync({ layers, clay, roll: rollKiln(1, [], ''), seed: 1 });
    const wet = fireLayersSync({ layers, clay, roll: rollKiln(1, [], 'drips'), seed: 1 });
    const code = glazeCode('soot');
    expect(wet.stats.glazeTexels.get(code)!).toBeGreaterThan(dry.stats.glazeTexels.get(code)!);
  });
});

describe('combo table', () => {
  it('has the spec combos, and Moonstone over anything', () => {
    expect(findCombo('ashBlue', 'mud')?.name).toBe('Midnight Oil');
    expect(findCombo('soot', 'oatmeal')?.name).toBe('Bonfire');
    expect(findCombo('duskLilac', 'soot')?.style).toBe('opalOver');
    expect(findCombo('mud', 'paleSage')).toBeUndefined();
  });
});

describe('naming and verdicts', () => {
  it('names the pot by shape and dominant glaze, reproducibly', () => {
    const { layers, clay } = potWith(dip('oatmeal', 0.1));
    const roll = rollKiln(9, ['oatmeal'], 'speckle');
    const out = fireLayersSync({ layers, clay, roll, seed: 9 });
    const r1 = summariseFiring(9, roll, out.stats, 'mug', false);
    const r2 = summariseFiring(9, roll, out.stats, 'mug', false);
    expect(r1).toEqual(r2);
    expect(r1.name).toMatch(/Shino Mug/);
    expect(r1.dominant).toBe('oatmeal');
    expect(r1.verdict.length).toBeGreaterThan(5);
  });

  it('a cursed pot gets a cursed name and the crow badge', () => {
    const { layers, clay } = potWith(dip('ashBlue', 0.1));
    const roll = rollKiln(9, ['ashBlue'], 'crow:whispering');
    const out = fireLayersSync({ layers, clay, roll, seed: 9 });
    const r = summariseFiring(9, roll, out.stats, 'jar', false);
    expect(r.name).toMatch(/Cobalt Jar/);
    expect(r.badges).toContain('crow');
  });

  it('Oxblood replaces Copper Red when rolled, and earns a badge', () => {
    const { layers, clay } = potWith(dip('chalkPink', 0.1));
    const roll = rollKiln(9, ['chalkPink'], 'rare');
    const out = fireLayersSync({ layers, clay, roll, seed: 9 });
    const r = summariseFiring(9, roll, out.stats, 'vase', false);
    expect(r.name).toMatch(/Oxblood Vase/);
    expect(r.badges).toContain('Oxblood');
  });

  it('a bare pot still gets a name', () => {
    const { layers, clay } = potWith();
    const roll = rollKiln(2, [], '');
    const out = fireLayersSync({ layers, clay, roll, seed: 2 });
    const r = summariseFiring(2, roll, out.stats, 'bowl', false);
    expect(r.dominant).toBeNull();
    expect(r.name).toMatch(/Bowl/);
  });
});

it('cursed names never say the same word twice', () => {
  const word = (s: string): string[] => s.toLowerCase().match(/[a-z]+/g) ?? [];
  for (const { adjectives, endings } of Object.values(CURSED)) {
    for (const a of adjectives) for (const e of endings) {
      const shared = word(a).filter((w) => word(e).includes(w));
      expect(shared, `${a} …${e}`).toEqual([]);
    }
  }
});
