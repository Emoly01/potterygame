import type { BandSize, Decoration, StampShape, Tool } from '../glaze/decorations';
import type { GlazeId } from '../glaze/glazes';
import { getPreset, type PresetId } from '../pot/presets';
import { setHeight, setPointRadius, type Profile } from '../pot/profile';

export type Step = 'throw' | 'glaze' | 'fire' | 'reveal' | 'shelf';

/** Decorations with history. Each entry is a whole list, so Clear is undoable too. */
export interface History {
  past: Decoration[][];
  present: Decoration[];
  future: Decoration[][];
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
  | { type: 'setStamp'; stamp: StampShape };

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
  }
}
