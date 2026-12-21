import { describe, expect, it } from 'vitest';
import { makePotName } from '../kiln/names';
import { makeRng } from '../lib/random';
import { initialPotState, potReducer, type PotState } from '../state/potReducer';
import { getPreset } from './presets';
import { sampleProfile } from './profile';
import {
  DEFAULT_RINGS,
  RING_BANDS,
  applyRings,
  roughnessAt,
  roughnessFor,
  throwRings,
  throwingOf,
} from './rings';

const avg = (r: readonly number[]) => r.reduce((a, b) => a + b, 0) / r.length;

/** Pulls the belly handle out and back a few times at the given pedal speed. */
function shapeAt(speed: number, s: PotState = initialPotState()): PotState {
  s = potReducer(s, { type: 'setWheelSpeed', speed });
  const r0 = s.profile.points[3].r;
  for (let i = 0; i < 6; i++) {
    s = potReducer(s, { type: 'moveHandle', index: 3, r: r0 + 25 });
    s = potReducer(s, { type: 'moveHandle', index: 3, r: r0 });
  }
  return s;
}

describe('the pedal', () => {
  it('slower means rougher', () => {
    expect(roughnessFor(0.1)).toBeGreaterThan(roughnessFor(0.5));
    expect(roughnessFor(0.5)).toBeGreaterThan(roughnessFor(0.95));
    expect(roughnessFor(1)).toBe(0);
  });

  it('a stopped wheel will not shape the clay', () => {
    const s = potReducer(initialPotState(), { type: 'setWheelSpeed', speed: 0 });
    const after = potReducer(s, { type: 'moveHandle', index: 3, r: 120 });
    expect(after).toBe(s);
  });

  it('shaping slowly leaves deep rings, quickly leaves smooth walls, where you pulled', () => {
    const slow = shapeAt(0.12);
    const fast = shapeAt(0.98);
    const v = slow.profile.points[3].y / slow.profile.points[slow.profile.points.length - 1].y;
    expect(roughnessAt(slow.rings, v)).toBeGreaterThan(0.6);
    expect(roughnessAt(fast.rings, v)).toBeLessThan(0.05);
    // The foot wasn't touched: it keeps its ordinary rings.
    expect(slow.rings[0]).toBeCloseTo(DEFAULT_RINGS[0], 2);
    expect(fast.rings[0]).toBeCloseTo(DEFAULT_RINGS[0], 2);
  });

  it('a tiny nudge barely changes the rings', () => {
    const r = throwRings(DEFAULT_RINGS, 0.5, 0.05, 0.02);
    expect(Math.abs(avg(r) - avg(DEFAULT_RINGS))).toBeLessThan(0.01);
  });

  it('a new preset starts with fresh rings; the pedal stays where it was', () => {
    let s = shapeAt(0.12);
    s = potReducer(s, { type: 'choosePreset', id: 'bowl' });
    expect(s.rings).toEqual(DEFAULT_RINGS);
    expect(s.wheelSpeed).toBeCloseTo(0.12);
  });
});

describe('rings on the pot', () => {
  const sampled = sampleProfile(getPreset('vase').profile, 0.5);

  it('ripple the wall, more when rougher, and leave the foot and lip alone', () => {
    const rough = applyRings(sampled, Array(RING_BANDS).fill(1), 2);
    const smooth = applyRings(sampled, Array(RING_BANDS).fill(0), 2);
    const dev = (s: typeof rough) => Math.max(...s.rs.map((r, k) => Math.abs(r - sampled.rs[k])));
    expect(dev(rough)).toBeGreaterThan(0.8);
    expect(dev(smooth)).toBeLessThan(0.2);
    expect(rough.rs[0]).toBeCloseTo(sampled.rs[0], 5);
    expect(rough.rs[rough.rs.length - 1]).toBeCloseTo(sampled.rs[sampled.rs.length - 1], 5);
    expect(sampled.rs).not.toBe(rough.rs); // input untouched
  });

  it('fade out when drawn too small to show', () => {
    const tiny = applyRings(sampled, Array(RING_BANDS).fill(1), 0.2);
    expect(tiny).toBe(sampled);
  });
});

describe('throwing character', () => {
  it('names the extremes only', () => {
    expect(throwingOf(DEFAULT_RINGS)).toBeNull();
    expect(throwingOf(Array(RING_BANDS).fill(0.9))).toBe('rippled');
    expect(throwingOf(Array(RING_BANDS).fill(0.02))).toBe('smooth');
  });

  it('can end up in the pot’s name', () => {
    const names = new Set<string>();
    for (let seed = 1; seed < 60; seed++) {
      names.add(
        makePotName(
          { shape: 'mug', shaped: true, glazeWord: 'Celadon', events: [], curse: null, throwing: 'rippled' },
          makeRng(seed),
        ),
      );
    }
    expect([...names].some((n) => /^(Rippled|Wobbly|Ridged|Slow-Thrown) /.test(n))).toBe(true);
  });
});
