/**
 * Glazes, as data. Add a glaze by adding an entry here (and, if it needs a new kind
 * of look, a `style` case in kiln/fire.ts).
 *
 * Raw is how it looks when painted: chalky and dull. Fired is what the kiln makes of it.
 */
export type GlazeId = 'ashBlue' | 'chalkPink' | 'mud' | 'paleSage' | 'oatmeal' | 'duskLilac' | 'soot';

export interface RGB {
  r: number;
  g: number;
  b: number;
}

/**
 * How a fired glaze behaves (see kiln/fire.ts):
 * - variegated: rich colour, lighter where thin, darker where it pools
 * - breaking:   one colour that breaks to another at rims and edges
 * - rustThin:   near-black, rusty where thin, with hare's-fur streaks
 * - translucent: tinted glass; the clay's throwing rings show through
 * - shino:      cream to warm orange, with iron speckles
 * - opal:       milky, and shimmers as the pot turns
 * - ember:      black, with a glowing orange crackle
 */
export type FiredStyle = 'variegated' | 'breaking' | 'rustThin' | 'translucent' | 'shino' | 'opal' | 'ember';

export interface FiredGlaze {
  name: string;
  /** Used in pot names ("Cobalt Jar of Mild Regret"). */
  short: string;
  style: FiredStyle;
  /** Main colour, and the colour it breaks or varies to. */
  a: RGB;
  b: RGB;
  /** 0 = matte, 1 = glassy. */
  gloss: number;
  note: string;
}

export interface Glaze {
  id: GlazeId;
  name: string;
  raw: RGB;
  fired: FiredGlaze;
  /** A rare result that sometimes replaces `fired` for the whole pot. */
  rare?: FiredGlaze & { odds: number };
}

export const GLAZES: readonly Glaze[] = [
  {
    id: 'ashBlue',
    name: 'Ash Blue',
    raw: { r: 146, g: 156, b: 166 },
    fired: {
      name: 'Cobalt Deep',
      short: 'Cobalt',
      style: 'variegated',
      a: { r: 22, g: 44, b: 128 },
      b: { r: 70, g: 112, b: 196 },
      gloss: 0.9,
      note: 'reliable, rich blue',
    },
  },
  {
    id: 'chalkPink',
    name: 'Chalk Pink',
    raw: { r: 214, g: 180, b: 172 },
    fired: {
      name: 'Copper Red',
      short: 'Copper Red',
      style: 'breaking',
      a: { r: 178, g: 28, b: 34 },
      b: { r: 222, g: 150, b: 132 },
      gloss: 0.9,
      note: 'bright red, clear at the rims',
    },
    rare: {
      name: 'Oxblood',
      short: 'Oxblood',
      style: 'breaking',
      a: { r: 98, g: 10, b: 22 },
      b: { r: 168, g: 54, b: 58 },
      gloss: 0.95,
      note: 'deep, dark, very rare',
      odds: 0.1,
    },
  },
  {
    id: 'mud',
    name: 'Mud',
    raw: { r: 124, g: 101, b: 84 },
    fired: {
      name: 'Tenmoku',
      short: 'Tenmoku',
      style: 'rustThin',
      a: { r: 28, g: 18, b: 13 },
      b: { r: 150, g: 70, b: 28 },
      gloss: 1,
      note: 'glossy black-brown, rust where thin',
    },
  },
  {
    id: 'paleSage',
    name: 'Pale Sage',
    raw: { r: 180, g: 190, b: 162 },
    fired: {
      name: 'Celadon',
      short: 'Celadon',
      style: 'translucent',
      a: { r: 118, g: 170, b: 134 },
      b: { r: 70, g: 128, b: 98 },
      gloss: 0.95,
      note: 'translucent jade green',
    },
  },
  {
    id: 'oatmeal',
    name: 'Oatmeal',
    raw: { r: 218, g: 204, b: 178 },
    fired: {
      name: 'Shino',
      short: 'Shino',
      style: 'shino',
      a: { r: 236, g: 218, b: 192 },
      b: { r: 222, g: 126, b: 66 },
      gloss: 0.45,
      note: 'warm orange with speckles',
    },
  },
  {
    id: 'duskLilac',
    name: 'Dusk Lilac',
    raw: { r: 170, g: 156, b: 178 },
    fired: {
      name: 'Moonstone',
      short: 'Moonstone',
      style: 'opal',
      a: { r: 214, g: 214, b: 228 },
      b: { r: 150, g: 168, b: 206 },
      gloss: 0.75,
      note: 'opalescent, shimmers as it turns',
    },
  },
  {
    id: 'soot',
    name: 'Soot',
    raw: { r: 76, g: 72, b: 70 },
    fired: {
      name: 'Ember',
      short: 'Ember',
      style: 'ember',
      a: { r: 20, g: 16, b: 16 },
      b: { r: 255, g: 128, b: 40 },
      gloss: 0.7,
      note: 'black with a glowing orange crackle',
    },
  },
];

/** Glazes are stored in the layer map as 1-based codes; 0 means bare clay. */
export function glazeCode(id: GlazeId): number {
  const i = GLAZES.findIndex((g) => g.id === id);
  if (i < 0) throw new Error(`Unknown glaze ${id}`);
  return i + 1;
}

export function glazeByCode(code: number): Glaze | undefined {
  return GLAZES[code - 1];
}

export function getGlaze(id: GlazeId): Glaze {
  return GLAZES[glazeCode(id) - 1];
}

export const css = ({ r, g, b }: RGB) => `rgb(${r}, ${g}, ${b})`;

export function rawCss(id: GlazeId): string {
  return css(getGlaze(id).raw);
}
