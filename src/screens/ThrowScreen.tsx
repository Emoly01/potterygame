import { useMemo, useRef, type Dispatch } from 'react';
import { PresetPicker } from '../components/PresetPicker';
import { PotStage, type PotStageHandle } from '../components/PotStage';
import { getPreset } from '../pot/presets';
import { CM_PER_UNIT, profileHeight } from '../pot/profile';
import type { SurfaceTexture } from '../pot/texture';
import type { PotAction, PotState } from '../state/potReducer';

interface Props {
  state: PotState;
  dispatch: Dispatch<PotAction>;
  texture: SurfaceTexture;
}

export function ThrowScreen({ state, dispatch, texture }: Props) {
  const stage = useRef<PotStageHandle>(null);
  const { profile } = state;

  const size = useMemo(() => {
    const height = profileHeight(profile) * CM_PER_UNIT;
    const widest = Math.max(...profile.points.map((p) => p.r)) * 2 * CM_PER_UNIT;
    return { height: height.toFixed(1), widest: widest.toFixed(1) };
  }, [profile]);

  return (
    <main className="screen throw-screen">
      <section className="stage-wrap" aria-label="Wheel">
        <div className="candle-glow" aria-hidden="true" />
        <PotStage
          ref={stage}
          profile={profile}
          texture={texture}
          editable
          onMoveHandle={(index, r, height) => dispatch({ type: 'moveHandle', index, r, height })}
        />
        <div className="turn-buttons">
          <button type="button" className="round-btn" aria-label="Turn left" onClick={() => stage.current?.nudge(1 / 8)}>
            ‹
          </button>
          <button type="button" className="round-btn" aria-label="Turn right" onClick={() => stage.current?.nudge(-1 / 8)}>
            ›
          </button>
        </div>
      </section>

      <aside className="panel">
        <header className="panel-head">
          <h2>Throw</h2>
          <p className="hint">
            Pull the handles to shape the clay. The top one sets the height. Drag the pot itself to turn it.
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

        <div className="panel-block">
          <h3>Surface (placeholder)</h3>
          <div className="segmented" role="group" aria-label="Surface">
            <button
              type="button"
              aria-pressed={state.surface === 'testPattern'}
              onClick={() => dispatch({ type: 'setSurface', surface: 'testPattern' })}
            >
              Test pattern
            </button>
            <button
              type="button"
              aria-pressed={state.surface === 'bareClay'}
              onClick={() => dispatch({ type: 'setSurface', surface: 'bareClay' })}
            >
              Bare clay
            </button>
          </div>
        </div>

        <div className="panel-foot">
          <button type="button" className="primary" disabled title="Glazing arrives in M2">
            Glaze it →
          </button>
          <p className="soon">Glazing arrives in M2.</p>
        </div>
      </aside>
    </main>
  );
}
