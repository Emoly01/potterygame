import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { KilnDoors } from './components/KilnDoors';
import { PotStage, type PotStageHandle } from './components/PotStage';
import { Shatter } from './components/Shatter';
import { StepRail } from './components/StepRail';
import { WheelPedal } from './components/WheelPedal';
import { GlazeSurface } from './glaze/surface';
import type { Firing } from './kiln/kiln';
import { FireStep } from './screens/FireStep';
import { GlazePanel } from './screens/GlazePanel';
import { RevealPanel, type RevealOutcome } from './screens/RevealPanel';
import { ThrowPanel } from './screens/ThrowPanel';
import { shelveTextures } from './shelf/library';
import { ShelfScreen } from './shelf/ShelfScreen';
import { loadShelf, saveShelf, type SaveResult } from './shelf/storage';
import { initialPotState, potReducer, type Step } from './state/potReducer';

/**
 * Which steps the rail lets you jump to, from each step. Fired pots can't go back,
 * and the kiln and an undecided reveal can't be left. The shelf keeps the pot in
 * progress on the wheel.
 */
const RAIL: Record<Step, Step[]> = {
  throw: ['throw', 'glaze', 'shelf'],
  glaze: ['throw', 'glaze', 'shelf'],
  fire: ['fire'],
  reveal: ['reveal'],
  shelf: ['throw', 'glaze', 'shelf'],
};

const SAVE_PROBLEMS: Record<Exclude<SaveResult, 'ok'>, string> = {
  full: 'Your browser’s storage is full, so the shelf couldn’t be saved. Your pots are safe until you close this tab.',
  unavailable: 'This browser won’t let the shelf be saved (private browsing?). Your pots last until you close this tab.',
};

type Snapshot = NonNullable<ReturnType<PotStageHandle['snapshot']>>;

export default function App() {
  const [state, dispatch] = useReducer(potReducer, undefined, () => initialPotState(loadShelf()));
  const [saveProblem, setSaveProblem] = useState<string | null>(null);
  // The pot's decorated surface. ?testpattern swaps bare clay for a debug grid.
  const [surface] = useState(
    () => new GlazeSurface({ testPattern: new URLSearchParams(location.search).has('testpattern') }),
  );
  const [firing, setFiring] = useState<Firing | null>(null);
  const [doorsOpen, setDoorsOpen] = useState(false);
  const [outcome, setOutcome] = useState<RevealOutcome>('deciding');
  const [shards, setShards] = useState<Snapshot | null>(null);
  const [stuck, setStuck] = useState(false);
  const stuckTimer = useRef(0);
  const onStuck = useCallback(() => {
    setStuck(true);
    clearTimeout(stuckTimer.current);
    stuckTimer.current = window.setTimeout(() => setStuck(false), 2600);
  }, []);
  const stage = useRef<PotStageHandle>(null);
  const { step } = state;
  const glazing = step === 'glaze';
  const history = state.decorations;

  useEffect(() => {
    surface.setDecorations(history.present);
  }, [history.present, surface]);

  // Save the shelf whenever it changes (not on the first render: that's what we just loaded).
  const loadedShelf = useRef(state.shelf);
  useEffect(() => {
    if (state.shelf === loadedShelf.current) return;
    const r = saveShelf(state.shelf);
    setSaveProblem(r === 'ok' ? null : SAVE_PROBLEMS[r]);
  }, [state.shelf]);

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

  const onFired = useCallback((f: Firing) => {
    setFiring(f);
    setDoorsOpen(false);
    setOutcome('deciding');
    dispatch({ type: 'fired', result: f.result, at: new Date().toISOString() });
  }, []);

  const smash = () => {
    const snap = stage.current?.snapshot();
    setOutcome('smashing');
    if (snap) setShards(snap);
    else setOutcome('smashed');
  };
  const shardsDone = useCallback(() => {
    setShards(null);
    setOutcome('smashed');
  }, []);

  const nextPot = (then: 'throw' | 'shelf' = 'throw') => {
    setFiring(null);
    setShards(null);
    setOutcome('deciding');
    dispatch({ type: 'newPot', then });
  };

  const shelve = () => {
    if (state.fired && firing) shelveTextures(state.fired.id, firing.textures);
    dispatch({ type: 'shelve' });
    setOutcome('shelved');
  };

  const stageMode = step === 'throw' ? 'throw' : step === 'glaze' ? 'glaze' : 'view';

  return (
    <div className="app">
      <header className="app-head">
        <h1 className="wordmark">
          <CrowMark />
          Kiln <span className="amp">&amp;</span> Crow
        </h1>
        <StepRail current={step} available={RAIL[step]} onGo={(s) => dispatch({ type: 'goTo', step: s })} />
      </header>

      <main className="screen">
        {step === 'fire' ? (
          <FireStep state={state} surface={surface} onFired={onFired} />
        ) : step === 'shelf' ? (
          <ShelfScreen
            shelf={state.shelf}
            surface={surface}
            dispatch={dispatch}
            saveProblem={saveProblem}
            backLabel={state.returnTo === 'glaze' ? '← Back to glazing' : '← Back to the wheel'}
            onBackToWheel={() => dispatch({ type: 'goTo', step: state.returnTo })}
          />
        ) : (
          <>
            <section className={`stage-wrap ${outcome === 'smashing' ? 'is-shaking' : ''}`} aria-label="Wheel">
              <div className="candle-glow" aria-hidden="true" />
              <PotStage
                ref={stage}
                profile={state.fired?.profile ?? state.profile}
                rings={state.fired?.rings ?? state.rings}
                wheelSpeed={state.wheelSpeed}
                onStuck={onStuck}
                surface={surface}
                fired={firing?.textures}
                mode={stageMode}
                hidden={step === 'reveal' && (outcome === 'smashing' || outcome === 'smashed')}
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
              {step === 'throw' && (
                <WheelPedal
                  speed={state.wheelSpeed}
                  onChange={(speed) => {
                    dispatch({ type: 'setWheelSpeed', speed });
                    if (stuck && speed > 0.04) setStuck(false);
                  }}
                />
              )}
              {step === 'throw' && stuck && (
                <p className="stage-note is-stuck" role="status">
                  The clay won’t budge on a still wheel. Give the pedal a press.
                </p>
              )}
              {step === 'reveal' && state.fired && <KilnDoors key={state.fired.id} onOpen={() => setDoorsOpen(true)} />}
              {shards && <Shatter snap={shards} onDone={shardsDone} />}
              <div className="turn-buttons">
                <button type="button" className="round-btn" aria-label="Turn left" onClick={() => stage.current?.nudge(1 / 8)}>
                  ‹
                </button>
                <button type="button" className="round-btn" aria-label="Turn right" onClick={() => stage.current?.nudge(-1 / 8)}>
                  ›
                </button>
              </div>
            </section>

            {step === 'throw' && <ThrowPanel state={state} dispatch={dispatch} />}
            {step === 'glaze' && <GlazePanel state={state} dispatch={dispatch} />}
            {step === 'reveal' && state.fired && (
              <RevealPanel
                pot={state.fired}
                open={doorsOpen}
                outcome={outcome}
                saveProblem={saveProblem}
                onShelve={shelve}
                onSmash={smash}
                onNext={() => nextPot('throw')}
                onShelf={() => nextPot('shelf')}
              />
            )}
          </>
        )}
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
