import { getGlaze, glazeCode, type GlazeId } from '../glaze/glazes';
import { makeRng, mixSeed } from '../lib/random';
import type { PresetId } from '../pot/presets';
import type { Throwing } from '../pot/rings';
import { COMBOS } from './combos';
import { crowVerdict } from './crow';
import { KILN_EVENTS, type Curse, type KilnEvent, type KilnRoll } from './events';
import { describeFiring, type FireStats } from './fire';
import { makePotName } from './names';

/** Everything the kiln decided, in plain data (safe to store with the pot). */
export interface KilnResult {
  seed: number;
  events: KilnEvent[];
  curse: Curse | null;
  /** Glazes that rolled their rare result (Chalk Pink → Oxblood). */
  rare: GlazeId[];
  /** The glaze covering most of the pot, or null if it went in bare. */
  dominant: GlazeId | null;
  /** Combo ids that showed up on the pot. */
  combos: string[];
  name: string;
  verdict: string;
  /** Rarity badges earned: 'crow', a rare glaze's name, or a rare combo id. */
  badges: string[];
  /**
   * The dice exactly as they fell. `rare` above only lists what shows; a rare glaze
   * hidden under another one still changes that one's colour, so re-firing needs this.
   */
  roll: KilnRoll;
}

export function summariseFiring(
  seed: number,
  roll: KilnRoll,
  stats: FireStats,
  shape: PresetId,
  shaped: boolean,
  throwing: Throwing = null,
): KilnResult {
  const rng = makeRng(mixSeed(seed, 0x6e616d65));
  const d = describeFiring(stats);
  const events = KILN_EVENTS.filter((e) => roll.events[e]);
  // Only count a rare glaze if it actually shows on the pot.
  const rare = roll.rare.filter((id) => (stats.glazeTexels.get(glazeCode(id)) ?? 0) > 0);
  const firedName = (id: GlazeId) => {
    const g = getGlaze(id);
    return g.rare && rare.includes(id) ? g.rare.short : g.fired.short;
  };
  const glazeWord = d.namingCombo ? d.namingCombo.name : d.dominant ? firedName(d.dominant) : null;
  const name = makePotName({ shape, shaped, glazeWord, events, curse: roll.curse, throwing }, rng);
  const combos = d.combos.map((c) => c.id);
  const verdict = crowVerdict(
    { curse: roll.curse, oxblood: rare.includes('chalkPink'), combos, events, dominant: d.dominant },
    rng,
  );
  const badges = [
    ...(roll.curse ? ['crow'] : []),
    ...rare.map((id) => getGlaze(id).rare!.name),
    ...d.combos.filter((c) => c.rare).map((c) => c.id),
  ];
  return {
    seed,
    events,
    curse: roll.curse,
    rare,
    dominant: d.dominant,
    combos,
    name,
    verdict,
    badges,
    roll: { events: { ...roll.events }, curse: roll.curse, rare: [...roll.rare] },
  };
}

/** The roll behind a stored result, for firing the pot again exactly. */
export function rollFromResult(r: Pick<KilnResult, 'roll'>): KilnRoll {
  return { events: { ...r.roll.events }, curse: r.roll.curse, rare: [...r.roll.rare] };
}

export function comboName(id: string): string {
  return COMBOS.find((c) => c.id === id)?.name ?? id;
}
