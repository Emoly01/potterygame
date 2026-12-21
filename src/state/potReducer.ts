import type { BandSize, Decoration, StampShape, Tool } from '../glaze/decorations';
import type { GlazeId } from '../glaze/glazes';
import type { KilnResult } from '../kiln/result';
import { getPreset, type PresetId } from '../pot/presets';
import { profileHeight, setHeight, setPointRadius, type Profile } from '../pot/profile';
import { DEFAULT_RINGS, DEFAULT_SPEED, STOPPED, throwRings, type Rings } from '../pot/rings';

export type Step = 'throw' | 'glaze' | 'fire' | 'reveal' | 'shelf';

/** Decorations with history. Each entry is a whole list, so Clear is undoable too. */
export interface History {
  past: Decoration[][];
  present: Decoration[];
  future: Decoration[][];
}

/**
 * A pot after the kiln, as plain data. Its shape, decorations and kiln result
 * (seed and roll) are enough to fire exactly the same pot again, which is all the
 * shelf stores.
 */
export interface FiredPot {
  id: string;
  firedAt: string;
  presetId: PresetId;
  shaped: boolean;
  profile: Profile;
  /** How it was thrown: ridge depth up the pot (see pot/rings.ts). */
  rings: Rings;
  decorations: Decoration[];
  result: KilnResult;
}

/** A pot on the shelf: its name can be changed, and it can be a favourite. */
export interface ShelvedPot extends FiredPot {
  name: string;
  favorite: boolean;
}

export const MAX_NAME_LENGTH = 60;

/** Tidies a typed name; empty means "use the kiln's name". */
export function cleanName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH).trim();
}

export interface PotState {
  step: Step;
  profile: Profile;
  /** The preset the shape started from. */
  presetId: PresetId;
  /** True once the shape has been pulled away from its preset. */
  shaped: boolean;
  /** Throwing rings, set by how fast the wheel turned while each part was shaped. */
  rings: Rings;
  /** The pedal, 0 (stopped) to 1 (flying). */
  wheelSpeed: number;
  decorations: History;
  tool: Tool;
  glaze: GlazeId;
  bandSize: BandSize;
  stamp: StampShape;
  /** The pot that just came out of the kiln (reveal step). */
  fired: FiredPot | null;
  /** Pots kept so far, newest last. Saved in localStorage (see shelf/storage.ts). */
  shelf: ShelvedPot[];
  /** Where Back from the shelf goes: the pot in progress stays on the wheel. */
  returnTo: 'throw' | 'glaze';
}

export type PotAction =
  | { type: 'goTo'; step: Step }
  | { type: 'choosePreset'; id: PresetId }
  /** Drag a handle: new radius, and for the lip handle optionally a new height. */
  | { type: 'moveHandle'; index: number; r: number; height?: number }
  | { type: 'setWheelSpeed'; speed: number }
  | { type: 'decorate'; decoration: Decoration }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'clear' }
  | { type: 'setTool'; tool: Tool }
  | { type: 'setGlaze'; glaze: GlazeId }
  | { type: 'setBandSize'; size: BandSize }
  | { type: 'setStamp'; stamp: StampShape }
  /** Out of the kiln: show it. */
  | { type: 'fired'; result: KilnResult; at: string }
  | { type: 'shelve' }
  /** Clear the wheel for the next pot (keeps tool and glaze choices, and the shelf). */
  | { type: 'newPot'; then?: 'throw' | 'shelf' }
  | { type: 'renamePot'; id: string; name: string }
  | { type: 'toggleFavorite'; id: string }
  /** Off the shelf and into pieces. */
  | { type: 'smashPot'; id: string };

const HISTORY_LIMIT = 100;

export function initialPotState(shelf: ShelvedPot[] = []): PotState {
  return {
    step: 'throw',
    profile: getPreset('vase').profile,
    presetId: 'vase',
    shaped: false,
    rings: DEFAULT_RINGS,
    wheelSpeed: DEFAULT_SPEED,
    decorations: { past: [], present: [], future: [] },
    tool: 'dip',
    glaze: 'ashBlue',
    bandSize: 'M',
    stamp: 'moon',
    fired: null,
    shelf,
    returnTo: 'throw',
  };
}

function commit(h: History, present: Decoration[]): History {
  return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present, future: [] };
}

export function potReducer(state: PotState, action: PotAction): PotState {
  const h = state.decorations;
  switch (action.type) {
    case 'goTo':
      if (action.step === state.step) return state;
      if (action.step === 'shelf') {
        // Visiting the shelf mid-pot keeps the pot; firing and an undecided reveal can't be left.
        if (state.step !== 'throw' && state.step !== 'glaze') return state;
        return { ...state, step: 'shelf', returnTo: state.step };
      }
      return { ...state, step: action.step };
    case 'choosePreset':
      return { ...state, profile: getPreset(action.id).profile, presetId: action.id, shaped: false, rings: DEFAULT_RINGS };
    case 'setWheelSpeed':
      return { ...state, wheelSpeed: Math.min(1, Math.max(0, action.speed)) };
    case 'moveHandle': {
      // Clay only moves on a turning wheel.
      if (state.wheelSpeed < STOPPED) return state;
      const before = state.profile;
      let profile = setPointRadius(before, action.index, action.r);
      if (action.height !== undefined) profile = setHeight(profile, action.height);
      const old = before.points[action.index];
      const now = profile.points[action.index];
      const moved = Math.abs(now.r - old.r) + Math.abs(profileHeight(profile) - profileHeight(before));
      if (moved === 0) return state;
      // The clay you just pulled takes on this speed's rings.
      const v = old.y / profileHeight(before);
      const rings = throwRings(state.rings, v, state.wheelSpeed, moved / 40);
      return { ...state, profile, rings, shaped: true };
    }
    case 'decorate':
      return { ...state, decorations: commit(h, [...h.present, action.decoration]) };
    case 'undo':
      if (h.past.length === 0) return state;
      return {
        ...state,
        decorations: { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] },
      };
    case 'redo':
      if (h.future.length === 0) return state;
      return {
        ...state,
        decorations: { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) },
      };
    case 'clear':
      if (h.present.length === 0) return state;
      return { ...state, decorations: commit(h, []) };
    case 'setTool':
      return { ...state, tool: action.tool };
    case 'setGlaze':
      return { ...state, glaze: action.glaze };
    case 'setBandSize':
      return { ...state, bandSize: action.size };
    case 'setStamp':
      return { ...state, stamp: action.stamp };
    case 'fired':
      return {
        ...state,
        step: 'reveal',
        fired: {
          id: `pot-${action.result.seed.toString(36)}-${Date.parse(action.at).toString(36)}`,
          firedAt: action.at,
          presetId: state.presetId,
          shaped: state.shaped,
          profile: state.profile,
          rings: state.rings,
          decorations: h.present,
          result: action.result,
        },
      };
    case 'shelve': {
      const pot = state.fired;
      if (!pot || state.shelf.some((p) => p.id === pot.id)) return state;
      return { ...state, shelf: [...state.shelf, { ...pot, name: pot.result.name, favorite: false }] };
    }
    case 'renamePot': {
      const shelf = state.shelf.map((p) =>
        p.id === action.id ? { ...p, name: cleanName(action.name) || p.result.name } : p,
      );
      return { ...state, shelf };
    }
    case 'toggleFavorite':
      return { ...state, shelf: state.shelf.map((p) => (p.id === action.id ? { ...p, favorite: !p.favorite } : p)) };
    case 'smashPot':
      return { ...state, shelf: state.shelf.filter((p) => p.id !== action.id) };
    case 'newPot': {
      const fresh = initialPotState();
      return {
        ...fresh,
        profile: getPreset(state.presetId).profile,
        presetId: state.presetId,
        tool: state.tool,
        glaze: state.glaze,
        bandSize: state.bandSize,
        stamp: state.stamp,
        wheelSpeed: state.wheelSpeed,
        shelf: state.shelf,
        step: action.then ?? 'throw',
      };
    }
  }
}
