import { describe, expect, it } from 'vitest';
import { dipEdge, dipFromLine, uDelta, type Band, type Dip, type Stamp } from './decorations';
import { glazeCode } from './glazes';
import { LayerMap, decorationRows, replayRows, type MaskProvider } from './layers';

const W = 256;
const H = 128;
// A solid square stands in for every stamp shape (no canvas in tests).
const solid: MaskProvider = (_shape, w, h) => ({ w, h, data: new Uint8Array(w * h).fill(1) });
const dip = (glaze: Dip['glaze'], v: number, tilt = 0): Dip => ({ kind: 'dip', glaze, u: 0.25, v, tilt, seed: 1 });
const at = (m: LayerMap, u: number, v: number) => Math.round(m.vRow(v)) * m.width + Math.floor(u * m.width);

describe('dip', () => {
  it('covers from the lip down to the line, and nothing below', () => {
    const m = new LayerMap(W, H);
    replayRows(m, [dip('mud', 0.5)], 0, H - 1, solid);
    expect(m.top[at(m, 0.1, 0.95)]).toBe(glazeCode('mud'));
    expect(m.top[at(m, 0.9, 0.6)]).toBe(glazeCode('mud'));
    expect(m.top[at(m, 0.5, 0.4)]).toBe(0);
  });

  it('records the glaze underneath where a second dip overlaps the first', () => {
    const m = new LayerMap(W, H);
    replayRows(m, [dip('mud', 0.3), dip('ashBlue', 0.7)], 0, H - 1, solid);
    const both = at(m, 0.5, 0.85);
    expect(m.top[both]).toBe(glazeCode('ashBlue'));
    expect(m.under[both]).toBe(glazeCode('mud'));
    const onlyFirst = at(m, 0.5, 0.5);
    expect(m.top[onlyFirst]).toBe(glazeCode('mud'));
    expect(m.under[onlyFirst]).toBe(0);
  });

  it('a slanted line gives a slanted edge, and a tap gives a level one', () => {
    const tap = dipFromLine('soot', { u: 0.3, v: 0.5 }, { u: 0.3, v: 0.5 }, 1);
    expect(tap.tilt).toBe(0);
    const slant = dipFromLine('soot', { u: 0.2, v: 0.4 }, { u: 0.3, v: 0.6 }, 1);
    expect(dipEdge(slant, 0.3)).toBeGreaterThan(dipEdge(slant, 0.2));
  });

  it('has no seam: the edge is the same just either side of u = 0', () => {
    const d = dipFromLine('soot', { u: 0.95, v: 0.4 }, { u: 0.05, v: 0.6 }, 42);
    expect(dipEdge(d, 0.9999)).toBeCloseTo(dipEdge(d, 0.0001), 2);
  });
});

describe('band', () => {
  const band: Band = { kind: 'band', glaze: 'paleSage', v: 0.5, halfWidth: 0.05, u0: 0.9, span: 0.2, seed: 3 };

  it('covers only the stretch the brush went round, across the seam', () => {
    const m = new LayerMap(W, H);
    replayRows(m, [band], 0, H - 1, solid);
    expect(m.top[at(m, 0.95, 0.5)]).toBe(glazeCode('paleSage'));
    expect(m.top[at(m, 0.05, 0.5)]).toBe(glazeCode('paleSage'));
    expect(m.top[at(m, 0.5, 0.5)]).toBe(0);
    expect(m.top[at(m, 0.95, 0.7)]).toBe(0);
  });

  it('stays inside the rows it says it touches', () => {
    const m = new LayerMap(W, H);
    const full = { ...band, span: 1 };
    replayRows(m, [full], 0, H - 1, solid);
    const [r0, r1] = decorationRows(m, full);
    for (let row = 0; row < H; row++) {
      const any = m.top.subarray(row * W, (row + 1) * W).some((x) => x !== 0);
      if (row < r0 || row > r1) expect(any).toBe(false);
    }
  });
});

describe('stamp', () => {
  it('wraps round the seam', () => {
    const m = new LayerMap(W, H);
    const s: Stamp = { kind: 'stamp', glaze: 'duskLilac', shape: 'moon', u: 0, v: 0.5, w: 0.1, h: 0.1 };
    replayRows(m, [s], 0, H - 1, solid);
    expect(m.top[at(m, 0.02, 0.5)]).toBe(glazeCode('duskLilac'));
    expect(m.top[at(m, 0.98, 0.5)]).toBe(glazeCode('duskLilac'));
  });
});

describe('partial redraw', () => {
  it('replaying a band of rows gives the same result as replaying everything', () => {
    const list = [
      dip('oatmeal', 0.35, 0.1),
      { kind: 'band', glaze: 'soot', v: 0.6, halfWidth: 0.04, u0: 0.1, span: 1, seed: 9 } as Band,
      { kind: 'stamp', glaze: 'chalkPink', shape: 'star', u: 0.5, v: 0.6, w: 0.08, h: 0.12 } as Stamp,
    ];
    const whole = new LayerMap(W, H);
    replayRows(whole, list, 0, H - 1, solid);
    const parts = new LayerMap(W, H);
    replayRows(parts, list, 0, 40, solid);
    replayRows(parts, list, 41, H - 1, solid);
    expect(parts.top).toEqual(whole.top);
    expect(parts.under).toEqual(whole.under);
  });
});

it('uDelta takes the short way round', () => {
  expect(uDelta(0.95, 0.05)).toBeCloseTo(0.1);
  expect(uDelta(0.05, 0.95)).toBeCloseTo(-0.1);
});
