import { describe, expect, it } from 'vitest';
import type { Decoration } from '../glaze/decorations';
import { initialPotState, potReducer, type PotAction } from './potReducer';

const d = (v: number): Decoration => ({ kind: 'dip', glaze: 'mud', u: 0, v, tilt: 0, seed: 1 });
const run = (...actions: PotAction[]) => actions.reduce(potReducer, initialPotState());

describe('decoration history', () => {
  it('undoes and redoes in order', () => {
    const a = d(0.3);
    const b = d(0.6);
    let s = run({ type: 'decorate', decoration: a }, { type: 'decorate', decoration: b });
    expect(s.decorations.present).toEqual([a, b]);
    s = potReducer(s, { type: 'undo' });
    expect(s.decorations.present).toEqual([a]);
    s = potReducer(s, { type: 'redo' });
    expect(s.decorations.present).toEqual([a, b]);
  });

  it('clear can be undone', () => {
    const a = d(0.3);
    let s = run({ type: 'decorate', decoration: a }, { type: 'clear' });
    expect(s.decorations.present).toEqual([]);
    s = potReducer(s, { type: 'undo' });
    expect(s.decorations.present).toEqual([a]);
  });

  it('a new action drops the redo stack', () => {
    let s = run({ type: 'decorate', decoration: d(0.3) }, { type: 'undo' }, { type: 'decorate', decoration: d(0.5) });
    expect(s.decorations.future).toEqual([]);
    s = potReducer(s, { type: 'redo' });
    expect(s.decorations.present).toHaveLength(1);
  });

  it('undo with nothing to undo is a no-op', () => {
    const s = initialPotState();
    expect(potReducer(s, { type: 'undo' })).toBe(s);
  });
});
