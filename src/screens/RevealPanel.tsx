import { CrowSay } from '../components/CrowSay';
import { css, getGlaze, type GlazeId } from '../glaze/glazes';
import { COMBOS } from '../kiln/combos';
import type { KilnEvent } from '../kiln/events';
import type { FiredPot } from '../state/potReducer';

export type RevealOutcome = 'deciding' | 'shelved' | 'smashing' | 'smashed';

const EVENT_LABELS: Record<KilnEvent, string> = {
  crackle: 'Crackle',
  drips: 'Drips',
  speckle: 'Speckle',
  pinholes: 'Pinholes',
};

const CURSE_LABELS = { glow: 'it glows', whispering: 'it whispers', cold: 'cold to the touch' } as const;

interface Props {
  pot: FiredPot;
  /** False until the kiln doors have opened: the details wait for the beat. */
  open: boolean;
  outcome: RevealOutcome;
  onShelve(): void;
  onSmash(): void;
  onNext(): void;
}

export function RevealPanel({ pot, open, outcome, onShelve, onSmash, onNext }: Props) {
  const r = pot.result;
  const glazes = [...new Set(pot.decorations.map((d) => d.glaze))] as GlazeId[];
  const combos = COMBOS.filter((c) => r.combos.includes(c.id));
  const settled = outcome === 'shelved' || outcome === 'smashed';

  return (
    <aside className={`panel reveal-panel ${open ? 'is-open' : ''}`}>
      <header className="panel-head">
        <p className="eyebrow">Fresh from the kiln</p>
        <h2 className="pot-name">{open ? r.name : '…'}</h2>
        {r.badges.length > 0 && open && (
          <p className="badges">
            {r.badges.map((b) => (
              <span key={b} className="badge">
                ✦ {b === 'crow' ? 'The Crow Got In' : (COMBOS.find((c) => c.id === b)?.name ?? b)}
              </span>
            ))}
          </p>
        )}
      </header>

      {open && <CrowSay className="reveal-crow" line={r.verdict} />}

      {open && (
        <div className="panel-block">
          <h3>What the kiln made</h3>
          {glazes.length === 0 && <p className="muted">Bare clay, toasted.</p>}
          <ul className="transforms">
            {glazes.map((id) => {
              const g = getGlaze(id);
              const fired = g.rare && r.rare.includes(id) ? g.rare : g.fired;
              return (
                <li key={id} className={fired === g.rare ? 'is-rare' : ''}>
                  <span className="dot" style={{ background: css(g.raw) }} />
                  <span className="raw-name">{g.name}</span>
                  <span className="arrow">→</span>
                  <span className="dot glossy" style={{ background: css(fired.a) }} />
                  <span className="fired-name">{fired.name}</span>
                </li>
              );
            })}
            {combos.map((c) => (
              <li key={c.id} className={c.rare ? 'is-rare' : ''}>
                <span className="dot glossy" style={{ background: `linear-gradient(135deg, ${css(c.a)}, ${css(c.b)})` }} />
                <span className="fired-name">
                  {c.name}
                  <span className="muted">
                    {' '}
                    · {getGlaze(c.top).name} over {c.under === '*' ? 'another glaze' : getGlaze(c.under).name}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {(r.events.length > 0 || r.curse) && (
            <p className="events">
              {r.events.map((e) => (
                <span key={e} className="chip">
                  {EVENT_LABELS[e]}
                </span>
              ))}
              {r.curse && <span className="chip cursed">The Crow Got In: {CURSE_LABELS[r.curse]}</span>}
            </p>
          )}
        </div>
      )}

      <div className="panel-foot">
        {outcome === 'deciding' && (
          <div className="foot-row">
            <button type="button" className="primary" disabled={!open} onClick={onShelve}>
              Shelve it
            </button>
            <button type="button" className="secondary smash" disabled={!open} onClick={onSmash}>
              Smash it
            </button>
          </div>
        )}
        {settled && (
          <>
            <p className="settled">
              {outcome === 'shelved'
                ? 'On the shelf. The shelf room opens in M4.'
                : 'Smashed. The crow is delighted. The crow is always delighted.'}
            </p>
            <button type="button" className="primary" onClick={onNext}>
              Throw another →
            </button>
          </>
        )}
        <p className="soon">Kiln seed {r.seed}</p>
      </div>
    </aside>
  );
}
