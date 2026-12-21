import { CrowSay } from '../components/CrowSay';
import { Badges, PotFacts } from '../components/PotFacts';
import type { FiredPot } from '../state/potReducer';

export type RevealOutcome = 'deciding' | 'shelved' | 'smashing' | 'smashed';

interface Props {
  pot: FiredPot;
  /** False until the kiln doors have opened: the details wait for the beat. */
  open: boolean;
  outcome: RevealOutcome;
  /** Set if the shelf couldn't be saved (browser storage full or off). */
  saveProblem?: string | null;
  onShelve(): void;
  onSmash(): void;
  onNext(): void;
  onShelf(): void;
}

export function RevealPanel({ pot, open, outcome, saveProblem, onShelve, onSmash, onNext, onShelf }: Props) {
  const r = pot.result;
  const settled = outcome === 'shelved' || outcome === 'smashed';

  return (
    <aside className={`panel reveal-panel ${open ? 'is-open' : ''}`}>
      <header className="panel-head">
        <p className="eyebrow">Fresh from the kiln</p>
        <h2 className="pot-name">{open ? r.name : '…'}</h2>
        {open && <Badges badges={r.badges} />}
      </header>

      {open && <CrowSay className="reveal-crow" line={r.verdict} />}
      {open && <PotFacts pot={pot} />}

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
                ? 'On the shelf. It looks smug already.'
                : 'Smashed. The crow is delighted. The crow is always delighted.'}
            </p>
            {outcome === 'shelved' && saveProblem && <p className="save-problem">{saveProblem}</p>}
            <div className="foot-row">
              <button type="button" className="primary" onClick={onNext}>
                Throw another →
              </button>
              {outcome === 'shelved' && (
                <button type="button" className="secondary" onClick={onShelf}>
                  See the shelf
                </button>
              )}
            </div>
          </>
        )}
        <p className="soon">Kiln seed {r.seed}</p>
      </div>
    </aside>
  );
}
