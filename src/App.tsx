import { useEffect, useReducer, useState } from 'react';
import { StepRail } from './components/StepRail';
import { SurfaceTexture, paintBareClay, paintTestPattern } from './pot/texture';
import { ThrowScreen } from './screens/ThrowScreen';
import { initialPotState, potReducer } from './state/potReducer';

export default function App() {
  const [state, dispatch] = useReducer(potReducer, undefined, initialPotState);
  // One unwrapped surface per pot. M2 paints decorations into it; M3 adds a fired twin.
  const [texture] = useState(() => new SurfaceTexture());

  useEffect(() => {
    if (state.surface === 'testPattern') paintTestPattern(texture);
    else paintBareClay(texture);
  }, [state.surface, texture]);

  return (
    <div className="app">
      <header className="app-head">
        <h1 className="wordmark">
          <CrowMark />
          Kiln <span className="amp">&amp;</span> Crow
        </h1>
        <StepRail current={state.step} available={['throw']} />
      </header>
      <ThrowScreen state={state} dispatch={dispatch} texture={texture} />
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
