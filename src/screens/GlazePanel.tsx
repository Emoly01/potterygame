import type { Dispatch, ReactNode } from 'react';
import { StampIcon } from '../components/StampIcon';
import type { BandSize, Tool } from '../glaze/decorations';
import { GLAZES, rawCss } from '../glaze/glazes';
import { STAMPS } from '../glaze/stamps';
import type { PotAction, PotState } from '../state/potReducer';

const TOOLS: { id: Tool; label: string; hint: string; icon: ReactNode }[] = [
  {
    id: 'dip',
    label: 'Dip',
    hint: 'Drag a line across the pot. Everything from the lip down to it goes in the glaze. Slant the line for a slanted dip, or just tap to dip level.',
    icon: (
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M6 9h20l-2 15a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3z" fill="none" />
        <path d="M7 15c4 2 6-2 9 0s6 2 9 0l-1.3 9a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3z" className="fill" />
      </svg>
    ),
  },
  {
    id: 'band',
    label: 'Band',
    hint: 'Press and hold where the stripe goes. The wheel speeds up and the brush lays it round. Let go early for part of a band.',
    icon: (
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M9 4h14c2 4 3 8 3 12s-1 8-3 12H9c-2-4-3-8-3-12s1-8 3-12z" fill="none" />
        <path d="M6.3 13h19.4v6H6.3z" className="fill" />
      </svg>
    ),
  },
  {
    id: 'stamp',
    label: 'Stamp',
    hint: 'Tap the pot to press the stamp in the chosen glaze. Drag to turn the pot.',
    icon: (
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M13 4h6v8h-6z" fill="none" />
        <path d="M8 12h16v6H8z" fill="none" />
        <path d="M6 22h20v4H6z" className="fill" />
      </svg>
    ),
  },
  {
    id: 'turn',
    label: 'Turn',
    hint: 'Drag the pot to turn it and look at the back. The arrows and arrow keys turn it too.',
    icon: (
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M25 13a10 10 0 1 0 1 7" fill="none" />
        <path d="M26 6v7h-7" fill="none" />
      </svg>
    ),
  },
];

const SIZES: { id: BandSize; label: string; px: number }[] = [
  { id: 'S', label: 'Thin', px: 4 },
  { id: 'M', label: 'Medium', px: 8 },
  { id: 'L', label: 'Wide', px: 14 },
];

export function GlazePanel({ state, dispatch }: { state: PotState; dispatch: Dispatch<PotAction> }) {
  const tool = TOOLS.find((t) => t.id === state.tool)!;
  const colour = rawCss(state.glaze);

  return (
    <aside className="panel">
      <header className="panel-head">
        <h2>Glaze</h2>
        <p className="hint">Raw glazes go on chalky and dull. Their real colours only show after the kiln.</p>
      </header>

      <div className="panel-block">
        <h3>Raw glaze</h3>
        <div className="swatches" role="radiogroup" aria-label="Raw glaze">
          {GLAZES.map((g) => (
            <button
              key={g.id}
              type="button"
              role="radio"
              aria-checked={g.id === state.glaze}
              className="swatch"
              onClick={() => dispatch({ type: 'setGlaze', glaze: g.id })}
            >
              <span className="swatch-pot" style={{ '--raw': rawCss(g.id) } as React.CSSProperties} />
              <span className="swatch-name">{g.name}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="panel-block">
        <h3>Tool</h3>
        <div className="tools" role="radiogroup" aria-label="Tool">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={t.id === state.tool}
              className="tool"
              style={{ '--raw': colour } as React.CSSProperties}
              onClick={() => dispatch({ type: 'setTool', tool: t.id })}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
        <p className="tool-hint">{tool.hint}</p>

        {state.tool === 'band' && (
          <div className="tool-options" role="radiogroup" aria-label="Brush width">
            {SIZES.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={s.id === state.bandSize}
                className="size"
                onClick={() => dispatch({ type: 'setBandSize', size: s.id })}
              >
                <span className="size-bar" style={{ height: s.px, background: colour }} />
                {s.label}
              </button>
            ))}
          </div>
        )}

        {state.tool === 'stamp' && (
          <div className="tool-options stamps" role="radiogroup" aria-label="Stamp">
            {STAMPS.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={s.id === state.stamp}
                aria-label={s.name}
                title={s.name}
                className="stamp"
                onClick={() => dispatch({ type: 'setStamp', stamp: s.id })}
              >
                <StampIcon shape={s.id} colour={colour} />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="panel-foot">
        <div className="foot-row">
          <button type="button" className="secondary" onClick={() => dispatch({ type: 'goTo', step: 'throw' })}>
            ← Wheel
          </button>
          <button type="button" className="primary" onClick={() => dispatch({ type: 'goTo', step: 'fire' })}>
            Fire it →
          </button>
        </div>
        <p className="soon">
          {state.decorations.present.length ? 'No going back once it’s in the kiln.' : 'Firing it bare is allowed. Bold, but allowed.'}
        </p>
      </div>
    </aside>
  );
}
