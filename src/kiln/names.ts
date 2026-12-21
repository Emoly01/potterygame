import type { Throwing } from '../pot/rings';
import type { PresetId } from '../pot/presets';
import { pick } from '../lib/random';
import type { Curse, KilnEvent } from './events';

/**
 * Pot names, as data. A name is built as
 *   [adjective] [glaze] [shape] [ending]
 * e.g. "Speckled Shino Mug, Probably Fine" or "Cursed Cobalt Jar of Mild Regret".
 */

export const SHAPE_NOUNS: Record<PresetId, string> = {
  bowl: 'Bowl',
  mug: 'Mug',
  vase: 'Vase',
  jar: 'Jar',
  budVase: 'Bud Vase',
};

export const EVENT_ADJECTIVES: Record<KilnEvent, readonly string[]> = {
  crackle: ['Crackled', 'Crazed', 'Fine-Cracked'],
  drips: ['Dripping', 'Weeping', 'Runny', 'Melting'],
  speckle: ['Speckled', 'Freckled', 'Iron-Flecked'],
  pinholes: ['Pinholed', 'Pockmarked', 'Slightly Holey'],
};

/** Used when the shape was reshaped by hand and nothing else happened. */
export const HANDMADE_ADJECTIVES = ['Wonky', 'Lopsided', 'Hand-Pulled', 'Earnest'];

/** How it was thrown: a slow wheel leaves ridges, a fast one leaves it smooth. */
export const THROWING_ADJECTIVES = {
  rippled: ['Rippled', 'Wobbly', 'Ridged', 'Slow-Thrown'],
  smooth: ['Glass-Smooth', 'Steady-Handed', 'Silken'],
} as const;

export const BARE = ['Bare', 'Naked', 'Unglazed', 'Honest'];

export const ENDINGS: readonly string[] = [
  ' of Mild Regret',
  ', Probably Fine',
  ' of Quiet Mornings',
  ' for Small Rituals',
  ', Slightly Smug',
  ' of Unclear Purpose',
  ' That Tried Its Best',
  ', Second Attempt',
  ' of the Long Winter',
  ' for Holding Grudges',
  ' of Gentle Chaos',
  ', Mostly Intentional',
  ' for Tea and Spite',
  ' of Small Hours',
  ', No Notes',
  ' of Questionable Lore',
  ' for Keeping Secrets',
  ', Approved by Nobody',
];

/** The Crow Got In: a curse gets its own adjective and its own ending. */
export const CURSED: Record<Curse, { adjectives: readonly string[]; endings: readonly string[] }> = {
  glow: {
    adjectives: ['Cursed', 'Haunted', 'Lantern-Lit'],
    endings: [' That Glows at Night', ' That Is Still Warm, Somehow', ' of the Wrong Moon'],
  },
  whispering: {
    adjectives: ['Whispering', 'Muttering', 'Haunted'],
    endings: [' (Do Not Listen)', ' That Knows Your Name', ' of Murmured Things'],
  },
  cold: {
    adjectives: ['Frostbitten', 'Ice-Veined', 'Cursed'],
    endings: [' That Never Warms', ' Cold to the Touch', ' of the Deep Winter'],
  },
};

export interface NameParts {
  shape: PresetId;
  shaped: boolean;
  /** The glaze or combo name to use, or null for an unglazed pot. */
  glazeWord: string | null;
  events: KilnEvent[];
  curse: Curse | null;
  /** Deep rings or glass-smooth walls, if the pot leans one way. */
  throwing?: Throwing;
}

export function makePotName(parts: NameParts, rng: () => number): string {
  const shape = SHAPE_NOUNS[parts.shape];
  const glaze = parts.glazeWord ?? pick(rng, BARE);
  if (parts.curse) {
    const c = CURSED[parts.curse];
    return `${pick(rng, c.adjectives)} ${glaze} ${shape}${pick(rng, c.endings)}`;
  }
  let adj = '';
  if (parts.events.length) adj = pick(rng, EVENT_ADJECTIVES[pick(rng, parts.events)]);
  else if (parts.throwing && rng() < 0.6) adj = pick(rng, THROWING_ADJECTIVES[parts.throwing]);
  else if (parts.shaped && rng() < 0.35) adj = pick(rng, HANDMADE_ADJECTIVES);
  const ending = rng() < 0.75 ? pick(rng, ENDINGS) : '';
  return `${adj ? adj + ' ' : ''}${glaze} ${shape}${ending}`;
}
