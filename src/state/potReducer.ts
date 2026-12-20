import { getPreset, type PresetId } from '../pot/presets';
import { setHeight, setPointRadius, type Profile } from '../pot/profile';

export type Step = 'throw' | 'glaze' | 'fire' | 'reveal' | 'shelf';
export type SurfaceMode = 'testPattern' | 'bareClay';

export interface PotState {
  step: Step;
  profile: Profile;
  /** The preset the shape started from. */
  presetId: PresetId;
  /** True once the shape has been pulled away from its preset. */
  shaped: boolean;
  surface: SurfaceMode;
}

export type PotAction =
  | { type: 'choosePreset'; id: PresetId }
  /** Drag a handle: new radius, and for the lip handle optionally a new height. */
  | { type: 'moveHandle'; index: number; r: number; height?: number }
  | { type: 'setSurface'; surface: SurfaceMode };

export function initialPotState(): PotState {
  return { step: 'throw', profile: getPreset('vase').profile, presetId: 'vase', shaped: false, surface: 'testPattern' };
}

export function potReducer(state: PotState, action: PotAction): PotState {
  switch (action.type) {
    case 'choosePreset':
      return { ...state, profile: getPreset(action.id).profile, presetId: action.id, shaped: false };
    case 'moveHandle': {
      let profile = setPointRadius(state.profile, action.index, action.r);
      if (action.height !== undefined) profile = setHeight(profile, action.height);
      return { ...state, profile, shaped: true };
    }
    case 'setSurface':
      return { ...state, surface: action.surface };
  }
}
