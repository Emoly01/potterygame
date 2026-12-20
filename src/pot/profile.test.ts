import { describe, expect, it } from 'vitest';
import { PRESETS } from './presets';
import {
  MAX_HEIGHT,
  MAX_R,
  MIN_FOOT_R,
  MIN_HEIGHT,
  MIN_R,
  profileHeight,
  radiusAt,
  sampleProfile,
  setHeight,
  setPointRadius,
} from './profile';

describe('presets', () => {
  it.each(PRESETS.map((p) => [p.name, p.profile] as const))('%s is a valid profile', (_, profile) => {
    const pts = profile.points;
    expect(pts.length).toBeGreaterThanOrEqual(6);
    expect(pts.length).toBeLessThanOrEqual(8);
    expect(pts[0].y).toBe(0);
    for (let i = 1; i < pts.length; i++) expect(pts[i].y).toBeGreaterThan(pts[i - 1].y);
    expect(profileHeight(profile)).toBeGreaterThanOrEqual(MIN_HEIGHT);
    expect(profileHeight(profile)).toBeLessThanOrEqual(MAX_HEIGHT);
    expect(pts[0].r).toBeGreaterThanOrEqual(MIN_FOOT_R);
  });
});

describe('editing', () => {
  const vase = PRESETS.find((p) => p.id === 'vase')!.profile;

  it('clamps radius, with a wider minimum at the foot', () => {
    expect(setPointRadius(vase, 3, 9999).points[3].r).toBe(MAX_R);
    expect(setPointRadius(vase, 3, 0).points[3].r).toBe(MIN_R);
    expect(setPointRadius(vase, 0, 0).points[0].r).toBe(MIN_FOOT_R);
  });

  it('does not mutate the original', () => {
    const before = vase.points[2].r;
    setPointRadius(vase, 2, 20);
    setHeight(vase, 100);
    expect(vase.points[2].r).toBe(before);
  });

  it('rescales heights proportionally and clamps', () => {
    const tall = setHeight(vase, 10_000);
    expect(profileHeight(tall)).toBe(MAX_HEIGHT);
    const short = setHeight(vase, 165);
    expect(short.points[0].y).toBe(0);
    short.points.forEach((pt, i) => expect(pt.y).toBeCloseTo(vase.points[i].y / 2));
  });
});

describe('sampling', () => {
  it('passes through every control point and stays inside the clamps', () => {
    for (const { profile } of PRESETS) {
      const s = sampleProfile(profile, 0.5);
      for (const pt of profile.points) expect(radiusAt(s, pt.y)).toBeCloseTo(pt.r, 0);
      for (const r of s.rs) {
        expect(r).toBeGreaterThanOrEqual(MIN_R * 0.8);
        expect(r).toBeLessThanOrEqual(MAX_R);
      }
      expect(s.ys[s.ys.length - 1]).toBe(profileHeight(profile));
    }
  });
});
