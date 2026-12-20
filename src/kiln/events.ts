import type { GlazeId } from '../glaze/glazes';
import { getGlaze } from '../glaze/glazes';
import { makeRng, mixSeed, pick } from '../lib/random';

/** Odds per firing. Each event is an independent roll. Tune freely. */
export const KILN_ODDS = {
  crackle: 0.15, // fine crackle lines over the glaze
  drips: 0.2, // glaze runs down at the lower edges
  speckle: 0.15, // iron spots
  pinholes: 0.05, // small flaws, still charming
  crowGotIn: 0.03, // a cursed variant
};

export type KilnEvent = 'crackle' | 'drips' | 'speckle' | 'pinholes';
export const KILN_EVENTS: readonly KilnEvent[] = ['crackle', 'drips', 'speckle', 'pinholes'];

/** What the crow did when it got in. */
export type Curse = 'glow' | 'whispering' | 'cold';
export const CURSES: readonly Curse[] = ['glow', 'whispering', 'cold'];

export interface KilnRoll {
  events: Record<KilnEvent, boolean>;
  curse: Curse | null;
  /** Glazes that rolled their rare result (e.g. Copper Red → Oxblood). */
  rare: GlazeId[];
}

/**
 * Rolls the kiln for a seed. `force` (from ?kiln=… in the URL, for testing) switches
 * events on regardless of the dice, e.g. "crackle,drips,crow:cold,rare".
 */
export function rollKiln(seed: number, glazes: readonly GlazeId[], force = ''): KilnRoll {
  const rng = makeRng(mixSeed(seed, 0x6b696c6e));
  const forced = new Set(force.split(',').map((s) => s.trim()).filter(Boolean));
  const events = {} as Record<KilnEvent, boolean>;
  for (const e of KILN_EVENTS) events[e] = rng() < KILN_ODDS[e] || forced.has(e);

  const crowRoll = rng();
  const curseRoll = pick(rng, CURSES);
  const forcedCrow = [...forced].find((f) => f === 'crow' || f.startsWith('crow:'));
  let curse: Curse | null = crowRoll < KILN_ODDS.crowGotIn ? curseRoll : null;
  if (forcedCrow) curse = (forcedCrow.split(':')[1] as Curse) || curseRoll;

  const rare: GlazeId[] = [];
  for (const id of [...new Set(glazes)].sort()) {
    const r = getGlaze(id).rare;
    if (r && (rng() < r.odds || forced.has('rare'))) rare.push(id);
  }
  return { events, curse, rare };
}
