import type { BandSize, Decoration, StampShape, Tool } from '../glaze/decorations';
import type { GlazeId } from '../glaze/glazes';
import type { KilnResult } from '../kiln/result';
import { getPreset, type PresetId } from '../pot/presets';
import { setHeight, setPointRadius, type Profile } from '../pot/profile';

export type Step = 'throw' | 'glaze' | 'fire' | 'reveal' | 'shelf';

/** Decorations with history. Each entry is a whole list, so Clear is undoable too. */
export interface History {
  past: Decoration[][];
  present: Decoration[];
  future: Decoration[][];
}

/**
 * A pot after the kiln, as plain data. Its seed, shape and decorations are enough
 * to rebuild exactly the same fired pot (M4 stores these on the shelf).
 */
export interface FiredPot {
  id: string;
  firedAt: string;
  presetId: PresetId;
  shaped: boolean;
  profile: Profile;
  decorations: Decoration[];
  result: KilnResult;
}

export interface PotState {
  step: Step;
  profile: Profile;
  /** The preset the shape started from. */
  presetId: PresetId;
  /** True once the shape has been pulled away from its preset. */
  shaped: boolean;
  decorations: History;
  tool: Tool;
  glaze: GlazeId;
  bandSize: BandSize;
  stamp: StampShape;
  /** The pot that just came out of the kiln (reveal step). */
  fired: FiredPot | null;
  /** Pots kept so far. In memory for now; M4 adds the shelf room and saving. */
  shelf: FiredPot[];
}

export type PotAction =
  | { type: 'goTo'; step: Step }
  | { type: 'choosePreset'; id: PresetId }
  /** Drag a handle: new radius, and for the lip handle optionally a new height. */
  | { type: 'moveHandle'; index: number; r: number; height?: number }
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
  | { type: 'newPot' };

const HISTORY_LIMIT = 100;

export function initialPotState(): PotState {
  return {
    step: 'throw',
    profile: getPreset('vase').profile,
    presetId: 'vase',
    shaped: false,
    decorations: { past: [], present: [], future: [] },
    tool: 'dip',
    glaze: 'ashBlue',
    bandSize: 'M',
    stamp: 'moon',
    fired: null,
    shelf: [],
  };
}

function commit(h: History, present: Decoration[]): History {
  return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present, future: [] };
}

export function potReducer(state: PotState, action: PotAction): PotState {
  const h = state.decorations;
  switch (action.type) {
    case 'goTo':
      return { ...state, step: action.step };
    case 'choosePreset':
      return { ...state, profile: getPreset(action.id).profile, presetId: action.id, shaped: false };
    case 'moveHandle': {
      let profile = setPointRadius(state.profile, action.index, action.r);
      if (action.height !== undefined) profile = setHeight(profile, action.height);
      return { ...state, profile, shaped: true };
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
          decorations: h.present,
          result: action.result,
        },
      };
    case 'shelve':
      if (!state.fired || state.shelf.some((p) => p.id === state.fired!.id)) return state;
      return { ...state, shelf: [...state.shelf, state.fired] };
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
        shelf: state.shelf,
      };
    }
  }
}
