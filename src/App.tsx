import { useEffect, useReducer, useRef, useState } from 'react';
import { PotStage, type PotStageHandle } from './components/PotStage';
import { StepRail } from './components/StepRail';
import { GlazeSurface } from './glaze/surface';
import { GlazePanel } from './screens/GlazePanel';
import { ThrowPanel } from './screens/ThrowPanel';
import { initialPotState, potReducer, type Step } from './state/potReducer';

const AVAILABLE: Step[] = ['throw', 'glaze'];

export default function App() {
  const [state, dispatch] = useReducer(potReducer, undefined, initialPotState);
  // The pot's decorated surface. ?testpattern swaps bare clay for a debug grid.
  const [surface] = useState(
    () => new GlazeSurface({ testPattern: new URLSearchParams(location.search).has('testpattern') }),
  );
  const stage = useRef<PotStageHandle>(null);
  const glazing = state.step === 'glaze';
  const history = state.decorations;

  useEffect(() => {
    surface.setDecorations(history.present);
  }, [history.present, surface]);

  // Ctrl/Cmd+Z to undo, Ctrl/Cmd+Shift+Z or Ctrl+Y to redo, while glazing.
  useEffect(() => {
    if (!glazing) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z') dispatch({ type: e.shiftKey ? 'redo' : 'undo' });
      else if (k === 'y') dispatch({ type: 'redo' });
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [glazing]);

  return (
    <div className="app">
      <header className="app-head">
        <h1 className="wordmark">
          <CrowMark />
          Kiln <span className="amp">&amp;</span> Crow
        </h1>
        <StepRail current={state.step} available={AVAILABLE} onGo={(step) => dispatch({ type: 'goTo', step })} />
      </header>

      <main className="screen">
        <section className="stage-wrap" aria-label="Wheel">
          <div className="candle-glow" aria-hidden="true" />
          <PotStage
            ref={stage}
            profile={state.profile}
            surface={surface}
            mode={glazing ? 'glaze' : 'throw'}
            tool={state.tool}
            glaze={state.glaze}
            bandSize={state.bandSize}
            stamp={state.stamp}
            onMoveHandle={(index, r, height) => dispatch({ type: 'moveHandle', index, r, height })}
            onDecorate={(decoration) => dispatch({ type: 'decorate', decoration })}
          />
          {glazing && (
            <div className="history" role="group" aria-label="History">
              <button type="button" className="pill-btn" disabled={!history.past.length} onClick={() => dispatch({ type: 'undo' })}>
                ↶ Undo
              </button>
              <button type="button" className="pill-btn" disabled={!history.future.length} onClick={() => dispatch({ type: 'redo' })}>
                Redo ↷
              </button>
              <button type="button" className="pill-btn" disabled={!history.present.length} onClick={() => dispatch({ type: 'clear' })}>
                Clear
              </button>
            </div>
          )}
          <div className="turn-buttons">
            <button type="button" className="round-btn" aria-label="Turn left" onClick={() => stage.current?.nudge(1 / 8)}>
              ‹
            </button>
            <button type="button" className="round-btn" aria-label="Turn right" onClick={() => stage.current?.nudge(-1 / 8)}>
              ›
            </button>
          </div>
        </section>

        {glazing ? <GlazePanel state={state} dispatch={dispatch} /> : <ThrowPanel state={state} dispatch={dispatch} />}
      </main>
    </div>
  );
}

function CrowMark() {
  return (
    <svg className="crow-mark" viewBox="0 0 48 32" aria-hidden="true">
      <path d="M6 22c6-1 10-4 13-9 2-4 6-7 11-7 3 0 5 1 6 3l6 1-5 2c1 5-2 10-8 12l3 6h-2l-3-5-3 1 2 4h-2l-2-4c-6 0-12-1-16-4z" />
      <circle cx="34" cy="9" r="1.1" className="crow-eye" />
    </svg>
  );
}
