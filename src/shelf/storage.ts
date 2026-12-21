import { GLAZES } from '../glaze/glazes';
import { PRESETS } from '../pot/presets';
import { DEFAULT_RINGS, isRings } from '../pot/rings';
import { cleanName, type ShelvedPot } from '../state/potReducer';

/**
 * The shelf in localStorage: recipes only (shape, decorations, kiln result), a few
 * KB a pot. The fired look is rebuilt from those; see shelf/library.ts.
 */
export const SHELF_KEY = 'kiln-and-crow/shelf';
const VERSION = 1;

interface Stored {
  version: number;
  pots: readonly unknown[];
}

const PRESET_IDS = new Set<string>(PRESETS.map((p) => p.id));
const GLAZE_IDS = new Set<string>(GLAZES.map((g) => g.id));
const KINDS = new Set(['dip', 'band', 'stamp']);

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/**
 * Checks a stored pot just enough that a damaged or hand-edited entry can't crash
 * the shelf. Anything that fails is left out, and is gone after the next save.
 */
export function parsePot(x: unknown): ShelvedPot | null {
  if (!isObj(x)) return null;
  const { id, firedAt, presetId, profile, decorations, result } = x;
  if (typeof id !== 'string' || typeof firedAt !== 'string' || Number.isNaN(Date.parse(firedAt))) return null;
  if (typeof presetId !== 'string' || !PRESET_IDS.has(presetId)) return null;
  if (!isObj(profile) || !Array.isArray(profile.points) || profile.points.length < 2) return null;
  if (!profile.points.every((p) => isObj(p) && isNum(p.y) && isNum(p.r))) return null;
  if (!Array.isArray(decorations)) return null;
  if (!decorations.every((d) => isObj(d) && KINDS.has(d.kind as string) && GLAZE_IDS.has(d.glaze as string))) return null;
  if (!isObj(result) || !isNum(result.seed) || typeof result.name !== 'string' || !isObj(result.roll)) return null;
  if (!Array.isArray(result.events) || !Array.isArray(result.badges) || !Array.isArray(result.combos)) return null;
  const pot = x as unknown as ShelvedPot;
  return {
    ...pot,
    shaped: x.shaped === true,
    // Pots shelved before the wheel had a pedal were thrown at a steady speed.
    rings: isRings(x.rings) ? x.rings : DEFAULT_RINGS,
    name: (typeof x.name === 'string' && cleanName(x.name)) || pot.result.name,
    favorite: x.favorite === true,
  };
}

export function loadShelf(storage: Storage | undefined = globalThis.localStorage): ShelvedPot[] {
  try {
    const raw = storage?.getItem(SHELF_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw) as Stored;
    if (!isObj(data) || data.version !== VERSION || !Array.isArray(data.pots)) return [];
    return data.pots.map(parsePot).filter((p): p is ShelvedPot => p !== null);
  } catch {
    return [];
  }
}

export type SaveResult = 'ok' | 'full' | 'unavailable';

export function saveShelf(pots: readonly ShelvedPot[], storage: Storage | undefined = globalThis.localStorage): SaveResult {
  if (!storage) return 'unavailable';
  try {
    storage.setItem(SHELF_KEY, JSON.stringify({ version: VERSION, pots } satisfies Stored));
    return 'ok';
  } catch (e) {
    return e instanceof DOMException && (e.name === 'QuotaExceededError' || e.code === 22) ? 'full' : 'unavailable';
  }
}
