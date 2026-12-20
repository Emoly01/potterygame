/**
 * Glazes, as data. Add a glaze by adding an entry here.
 *
 * M2 only knows what a glaze looks like raw: chalky and dull. The fired colour,
 * the combo table and the rare rolls arrive with the kiln in M3.
 */
export type GlazeId = 'ashBlue' | 'chalkPink' | 'mud' | 'paleSage' | 'oatmeal' | 'duskLilac' | 'soot';

export interface Glaze {
  id: GlazeId;
  name: string;
  /** Raw colour as painted, sRGB 0–255. */
  raw: { r: number; g: number; b: number };
}

export const GLAZES: readonly Glaze[] = [
  { id: 'ashBlue', name: 'Ash Blue', raw: { r: 146, g: 156, b: 166 } },
  { id: 'chalkPink', name: 'Chalk Pink', raw: { r: 214, g: 180, b: 172 } },
  { id: 'mud', name: 'Mud', raw: { r: 124, g: 101, b: 84 } },
  { id: 'paleSage', name: 'Pale Sage', raw: { r: 180, g: 190, b: 162 } },
  { id: 'oatmeal', name: 'Oatmeal', raw: { r: 218, g: 204, b: 178 } },
  { id: 'duskLilac', name: 'Dusk Lilac', raw: { r: 170, g: 156, b: 178 } },
  { id: 'soot', name: 'Soot', raw: { r: 76, g: 72, b: 70 } },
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

export function rawCss(id: GlazeId): string {
  const { r, g, b } = GLAZES[glazeCode(id) - 1].raw;
  return `rgb(${r}, ${g}, ${b})`;
}
