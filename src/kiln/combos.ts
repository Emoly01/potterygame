import type { GlazeId, RGB } from '../glaze/glazes';

/**
 * What happens where one glaze goes over another. Looked up as "top over under".
 * Overlaps not in this table get a variegated blend of the two fired colours.
 *
 * Styles (see fire.ts):
 * - streaks:  two colours run together in long vertical streaks
 * - flames:   tongues of `b` licking up through `a`, faintly glowing
 * - mottle:   soft blotches of `a` and `b`
 * - opalOver: the glaze underneath, milkier, with a shimmer on top
 */
export type ComboStyle = 'streaks' | 'flames' | 'mottle' | 'opalOver';

export interface Combo {
  id: string;
  top: GlazeId;
  /** '*' matches any glaze underneath. */
  under: GlazeId | '*';
  name: string;
  style: ComboStyle;
  a: RGB;
  b: RGB;
  gloss: number;
  /** Rare combos get a badge on the shelf (M4). */
  rare: boolean;
}

export const COMBOS: readonly Combo[] = [
  {
    id: 'midnightOil',
    top: 'ashBlue',
    under: 'mud',
    name: 'Midnight Oil',
    style: 'streaks',
    a: { r: 12, g: 14, b: 34 },
    b: { r: 48, g: 82, b: 168 },
    gloss: 1,
    rare: false,
  },
  {
    id: 'bonfire',
    top: 'soot',
    under: 'oatmeal',
    name: 'Bonfire',
    style: 'flames',
    a: { r: 26, g: 16, b: 12 },
    b: { r: 238, g: 116, b: 36 },
    gloss: 0.7,
    rare: true,
  },
  {
    id: 'peachBloom',
    top: 'paleSage',
    under: 'chalkPink',
    name: 'Peach Bloom',
    style: 'mottle',
    a: { r: 222, g: 140, b: 120 },
    b: { r: 128, g: 168, b: 128 },
    gloss: 0.9,
    rare: true,
  },
  {
    id: 'bruisedPlum',
    top: 'chalkPink',
    under: 'ashBlue',
    name: 'Bruised Plum',
    style: 'mottle',
    a: { r: 92, g: 30, b: 78 },
    b: { r: 140, g: 50, b: 96 },
    gloss: 0.9,
    rare: false,
  },
  {
    id: 'rustAndHoney',
    top: 'oatmeal',
    under: 'mud',
    name: 'Rust & Honey',
    style: 'streaks',
    a: { r: 120, g: 52, b: 20 },
    b: { r: 226, g: 168, b: 82 },
    gloss: 0.6,
    rare: false,
  },
  {
    id: 'moonstoneOver',
    top: 'duskLilac',
    under: '*',
    name: 'Moonlit',
    style: 'opalOver',
    // Only the reveal's swatch uses these; the firing keeps the glaze underneath.
    a: { r: 214, g: 214, b: 228 },
    b: { r: 150, g: 168, b: 206 },
    gloss: 0.85,
    rare: false,
  },
];

export function findCombo(top: GlazeId, under: GlazeId): Combo | undefined {
  return COMBOS.find((c) => c.top === top && c.under === under) ?? COMBOS.find((c) => c.top === top && c.under === '*');
}
