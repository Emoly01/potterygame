import { describe, expect, it } from 'vitest';
import type { Dip } from '../glaze/decorations';
import type { GlazeId } from '../glaze/glazes';
import { LayerMap, replayRows, type MaskProvider } from '../glaze/layers';
import { rollKiln } from '../kiln/events';
import { fireLayersSync } from '../kiln/fire';
import { rollFromResult, summariseFiring } from '../kiln/result';
import { getPreset } from '../pot/presets';
import { DEFAULT_RINGS } from '../pot/rings';
import { fillBareClay } from '../pot/texture';
import { initialPotState, potReducer, type PotAction, type PotState, type ShelvedPot } from '../state/potReducer';
import { SHELF_KEY, loadShelf, saveShelf } from './storage';
import { downsample } from './thumbs';

const W = 256;
const H = 128;
const solid: MaskProvider = (_s, w, h) => ({ w, h, data: new Uint8Array(w * h).fill(1) });
const dip = (glaze: GlazeId, v: number): Dip => ({ kind: 'dip', glaze, u: 0, v, tilt: 0, seed: 5 });

/** A tiny in-memory localStorage. `quota` (chars) makes setItem throw like a full browser. */
class FakeStorage implements Storage {
  private data = new Map<string, string>();
  constructor(private quota = Infinity) {}
  get length() {
    return this.data.size;
  }
  clear() {
    this.data.clear();
  }
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  key(i: number) {
    return [...this.data.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
  setItem(k: string, v: string) {
    if (v.length > this.quota) throw new DOMException('full', 'QuotaExceededError');
    this.data.set(k, v);
  }
}

/** Fires some dips for real and returns everything a shelved pot would hold. */
function firedPot(dips: Dip[], seed: number, force = '') {
  const layers = new LayerMap(W, H);
  replayRows(layers, dips, 0, H - 1, solid);
  const clay = new Uint8ClampedArray(W * H * 4);
  fillBareClay(clay, W, H);
  const roll = rollKiln(seed, [...new Set(dips.map((d) => d.glaze))], force);
  const fired = fireLayersSync({ layers, clay, roll, seed });
  const result = summariseFiring(seed, roll, fired.stats, 'jar', false);
  return { layers, clay, roll, fired, result };
}

function shelvedState(): PotState {
  const { result } = firedPot([dip('ashBlue', 0.5)], 9);
  const actions: PotAction[] = [
    { type: 'decorate', decoration: dip('ashBlue', 0.5) },
    { type: 'goTo', step: 'fire' },
    { type: 'fired', result, at: '2026-12-21T10:00:00.000Z' },
    { type: 'shelve' },
  ];
  return actions.reduce(potReducer, initialPotState());
}

describe('re-firing a stored pot', () => {
  it('comes out pixel-identical after a trip through storage', () => {
    const dips = [dip('mud', 0.25), dip('ashBlue', 0.55), dip('soot', 0.8)];
    const { layers, clay, fired, result } = firedPot(dips, 4242, 'crackle,drips,speckle,crow:whispering');
    const store = new FakeStorage();
    const pot: ShelvedPot = {
      id: 'p1',
      firedAt: '2026-12-21T10:00:00.000Z',
      presetId: 'jar',
      shaped: false,
      profile: getPreset('jar').profile,
      rings: DEFAULT_RINGS,
      decorations: dips,
      result,
      name: result.name,
      favorite: false,
    };
    expect(saveShelf([pot], store)).toBe('ok');
    const [back] = loadShelf(store);
    const again = fireLayersSync({ layers, clay, roll: rollFromResult(back.result), seed: back.result.seed });
    expect(again.pixels).toEqual(fired.pixels);
    expect(again.glow).toEqual(fired.glow);
  });

  it('keeps a rare roll that is hidden under another glaze (it still tints the overlap)', () => {
    // Copper Red under Mud everywhere: Oxblood never shows on top, but the blend uses it.
    const dips = [dip('chalkPink', 0.3), dip('mud', 0.2)];
    const { layers, clay, roll, fired, result } = firedPot(dips, 31, 'rare');
    expect(roll.rare).toEqual(['chalkPink']);
    expect(result.rare).toEqual([]); // no Oxblood badge: you can't see it
    const again = fireLayersSync({ layers, clay, roll: rollFromResult(result), seed: 31 });
    expect(again.pixels).toEqual(fired.pixels);
    const forgetful = fireLayersSync({ layers, clay, roll: { ...roll, rare: [] }, seed: 31 });
    expect(forgetful.pixels).not.toEqual(fired.pixels);
  });
});

describe('shelf storage', () => {
  it('round-trips the shelf', () => {
    const s = shelvedState();
    const store = new FakeStorage();
    expect(saveShelf(s.shelf, store)).toBe('ok');
    expect(loadShelf(store)).toEqual(s.shelf);
  });

  it('starts empty on missing, broken or future data', () => {
    const store = new FakeStorage();
    expect(loadShelf(store)).toEqual([]);
    store.setItem(SHELF_KEY, '{not json');
    expect(loadShelf(store)).toEqual([]);
    store.setItem(SHELF_KEY, JSON.stringify({ version: 99, pots: [] }));
    expect(loadShelf(store)).toEqual([]);
    expect(loadShelf(undefined)).toEqual([]);
  });

  it('skips a damaged pot but keeps the rest', () => {
    const good = shelvedState().shelf[0];
    const store = new FakeStorage();
    const bad = { ...good, id: 'bad', decorations: [{ kind: 'dip', glaze: 'unobtainium' }] };
    store.setItem(SHELF_KEY, JSON.stringify({ version: 1, pots: [good, bad, null, { id: 3 }] }));
    expect(loadShelf(store).map((p) => p.id)).toEqual([good.id]);
  });

  it('says so when the browser is out of room', () => {
    expect(saveShelf(shelvedState().shelf, new FakeStorage(10))).toBe('full');
    expect(saveShelf([], undefined)).toBe('unavailable');
  });
});

describe('shelf actions', () => {
  it('shelving keeps the kiln name and is not a favorite yet', () => {
    const s = shelvedState();
    expect(s.shelf).toHaveLength(1);
    expect(s.shelf[0].name).toBe(s.fired!.result.name);
    expect(s.shelf[0].favorite).toBe(false);
    expect(potReducer(s, { type: 'shelve' }).shelf).toHaveLength(1);
  });

  it('renames (tidily), and an empty name goes back to the kiln name', () => {
    const s = shelvedState();
    const id = s.shelf[0].id;
    let t = potReducer(s, { type: 'renamePot', id, name: '  Gran’s   good   jar ' });
    expect(t.shelf[0].name).toBe('Gran’s good jar');
    t = potReducer(t, { type: 'renamePot', id, name: '   ' });
    expect(t.shelf[0].name).toBe(s.shelf[0].result.name);
    t = potReducer(t, { type: 'renamePot', id, name: 'x'.repeat(200) });
    expect(t.shelf[0].name).toHaveLength(60);
  });

  it('favorites and smashes', () => {
    const s = shelvedState();
    const id = s.shelf[0].id;
    const fav = potReducer(s, { type: 'toggleFavorite', id });
    expect(fav.shelf[0].favorite).toBe(true);
    expect(potReducer(fav, { type: 'toggleFavorite', id }).shelf[0].favorite).toBe(false);
    expect(potReducer(fav, { type: 'smashPot', id }).shelf).toEqual([]);
  });

  it('visiting the shelf keeps the pot in progress, but not from the kiln or an open reveal', () => {
    let s = potReducer(initialPotState(), { type: 'decorate', decoration: dip('mud', 0.5) });
    s = potReducer(s, { type: 'goTo', step: 'glaze' });
    s = potReducer(s, { type: 'goTo', step: 'shelf' });
    expect(s.step).toBe('shelf');
    expect(s.returnTo).toBe('glaze');
    expect(s.decorations.present).toHaveLength(1);
    expect(potReducer(s, { type: 'goTo', step: s.returnTo }).step).toBe('glaze');

    const firing = potReducer(initialPotState(), { type: 'goTo', step: 'fire' });
    expect(potReducer(firing, { type: 'goTo', step: 'shelf' }).step).toBe('fire');
    const revealing = shelvedState();
    expect(potReducer(revealing, { type: 'goTo', step: 'shelf' }).step).toBe('reveal');
  });

  it('after the reveal, the next pot can start from the shelf', () => {
    const s = potReducer(shelvedState(), { type: 'newPot', then: 'shelf' });
    expect(s.step).toBe('shelf');
    expect(s.fired).toBeNull();
    expect(s.shelf).toHaveLength(1);
    expect(s.returnTo).toBe('throw');
  });
});

describe('thumbnails', () => {
  it('average colour and gloss, and keep the brightest glow phase', () => {
    const pixels = new Uint8ClampedArray(4 * 2 * 4);
    // A 4×2 texture: left 2×2 block red-ish, right block blue-ish.
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 4; x++) {
        const o = (y * 4 + x) * 4;
        pixels.set(x < 2 ? [200, 0, 0, 255] : [0, 0, 100, 0], o);
      }
    const glow = new Uint8ClampedArray(4 * 2 * 4);
    glow.set([80, 80, 80, 33], 0);
    glow.set([200, 200, 200, 99], 4);
    const t = downsample({ width: 4, height: 2, pixels, glow, shimmer: null }, 2);
    expect([t.width, t.height]).toEqual([2, 1]);
    expect([...t.pixels]).toEqual([200, 0, 0, 255, 0, 0, 100, 0]);
    expect(t.glow![3]).toBe(99);
    expect(t.glow![0]).toBe(70);
    expect(t.shimmer).toBeNull();
  });
});
