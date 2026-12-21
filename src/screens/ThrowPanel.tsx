import { useMemo, type Dispatch } from 'react';
import { PresetPicker } from '../components/PresetPicker';
import { getPreset } from '../pot/presets';
import { CM_PER_UNIT, profileHeight } from '../pot/profile';
import type { PotAction, PotState } from '../state/potReducer';

export function ThrowPanel({ state, dispatch }: { state: PotState; dispatch: Dispatch<PotAction> }) {
  const { profile } = state;
  const size = useMemo(() => {
    const height = profileHeight(profile) * CM_PER_UNIT;
    const widest = Math.max(...profile.points.map((p) => p.r)) * 2 * CM_PER_UNIT;
    return { height: height.toFixed(1), widest: widest.toFixed(1) };
  }, [profile]);
  const glazed = state.decorations.present.length > 0;

  return (
    <aside className="panel">
      <header className="panel-head">
        <h2>Throw</h2>
        <p className="hint">
          Pull the handles to shape the clay; the top one sets the height. The pedal sets the wheel’s speed:
          slow leaves deep throwing rings where you pull, fast leaves the wall smooth.
        </p>
      </header>

      <div className="panel-block">
        <h3>Start from</h3>
        <PresetPicker current={state.presetId} onChoose={(id) => dispatch({ type: 'choosePreset', id })} />
      </div>

      <div className="panel-block measure">
        <div>
          <span className="measure-num">{size.height}</span>
          <span className="measure-unit">cm tall</span>
        </div>
        <div>
          <span className="measure-num">{size.widest}</span>
          <span className="measure-unit">cm wide</span>
        </div>
        <p className="measure-note">
          {getPreset(state.presetId).name}
          {state.shaped ? ', reshaped by hand' : ''}
        </p>
      </div>

      <div className="panel-foot">
        {glazed && <p className="soon">Reshaping stretches the glaze with the clay.</p>}
        <button type="button" className="primary" onClick={() => dispatch({ type: 'goTo', step: 'glaze' })}>
          Glaze it →
        </button>
      </div>
    </aside>
  );
}
