import { useCallback, useEffect, useRef, useState, type Dispatch } from 'react';
import { CrowSay } from '../components/CrowSay';
import { Badges, PotFacts } from '../components/PotFacts';
import { PotStage, type PotStageHandle } from '../components/PotStage';
import { Shatter } from '../components/Shatter';
import type { GlazeSurface } from '../glaze/surface';
import type { FiredTextures } from '../kiln/kiln';
import { MAX_NAME_LENGTH, type PotAction, type ShelvedPot } from '../state/potReducer';
import { clayPlaceholder, forgetPot, getFull, getThumb } from './library';

type Snapshot = NonNullable<ReturnType<PotStageHandle['snapshot']>>;

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export function firedOn(pot: ShelvedPot): string {
  return dateFormat.format(new Date(pot.firedAt));
}

const noop = () => undefined;

interface Props {
  pot: ShelvedPot;
  /** The app's glazing surface: PotStage wants one, but only the fired look is shown. */
  surface: GlazeSurface;
  dispatch: Dispatch<PotAction>;
  onBack(): void;
  onSmashed(name: string): void;
}

/** One shelved pot, large and turning, with everything the kiln said about it. */
export function ShelfDetail({ pot, surface, dispatch, onBack, onSmashed }: Props) {
  const stage = useRef<PotStageHandle>(null);
  const [tex, setTex] = useState<FiredTextures>(clayPlaceholder);
  const [sharp, setSharp] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [shards, setShards] = useState<Snapshot | null>(null);
  const [gone, setGone] = useState(false);

  // Shelf-size look straight away, then fire it again at full size.
  useEffect(() => {
    const ctl = new AbortController();
    let sharpNow = false;
    getThumb(pot, ctl.signal).then(
      (t) => !sharpNow && !ctl.signal.aborted && setTex(t),
      noop,
    );
    getFull(pot, ctl.signal).then((t) => {
      sharpNow = true;
      if (ctl.signal.aborted) return;
      setTex(t);
      setSharp(true);
    }, noop);
    return () => ctl.abort();
    // Keyed on the id: renaming or favoriting makes a new pot object with the same look.
  }, [pot.id]);

  const smash = () => {
    const snap = stage.current?.snapshot();
    setConfirming(false);
    setGone(true);
    if (snap) setShards(snap);
    else finishSmash();
  };
  const finishSmash = useCallback(() => {
    setShards(null);
    forgetPot(pot.id);
    dispatch({ type: 'smashPot', id: pot.id });
    onSmashed(pot.name);
  }, [dispatch, onSmashed, pot.id, pot.name]);

  return (
    <>
      <section className={`stage-wrap ${shards ? 'is-shaking' : ''}`} aria-label="Pot">
        <div className="candle-glow" aria-hidden="true" />
        <PotStage
          ref={stage}
          profile={pot.profile}
          rings={pot.rings}
          surface={surface}
          fired={tex}
          mode="view"
          hidden={gone}
          tool="dip"
          glaze="ashBlue"
          bandSize="M"
          stamp="moon"
          onMoveHandle={noop}
          onDecorate={noop}
        />
        {!sharp && !gone && <p className="stage-note">Taking a closer look…</p>}
        {shards && <Shatter snap={shards} onDone={finishSmash} />}
        <div className="turn-buttons">
          <button type="button" className="round-btn" aria-label="Turn left" onClick={() => stage.current?.nudge(1 / 8)}>
            ‹
          </button>
          <button type="button" className="round-btn" aria-label="Turn right" onClick={() => stage.current?.nudge(-1 / 8)}>
            ›
          </button>
        </div>
      </section>

      <aside className="panel shelf-detail-panel">
        <header className="panel-head">
          <p className="eyebrow">On the shelf · fired {firedOn(pot)}</p>
          {editing ? (
            <NameEditor
              name={pot.name}
              onDone={(name) => {
                if (name !== null) dispatch({ type: 'renamePot', id: pot.id, name });
                setEditing(false);
              }}
            />
          ) : (
            <h2 className="pot-name">{pot.name}</h2>
          )}
          {pot.name !== pot.result.name && !editing && <p className="kiln-name">The kiln called it {pot.result.name}.</p>}
          <div className="name-actions">
            {!editing && (
              <button type="button" className="pill-btn" onClick={() => setEditing(true)} disabled={gone}>
                ✎ Rename
              </button>
            )}
            <button
              type="button"
              className={`pill-btn fav-btn ${pot.favorite ? 'is-on' : ''}`}
              aria-pressed={pot.favorite}
              disabled={gone}
              onClick={() => dispatch({ type: 'toggleFavorite', id: pot.id })}
            >
              {pot.favorite ? '★ Favorite' : '☆ Favorite'}
            </button>
          </div>
          <Badges badges={pot.result.badges} />
        </header>

        <CrowSay className="reveal-crow" line={pot.result.verdict} />
        <PotFacts pot={pot} />

        <div className="panel-foot">
          {confirming ? (
            <>
              <p className="settled">Smash {pot.name}? There’s no gluing it back.</p>
              <div className="foot-row">
                <button type="button" className="secondary smash is-armed" onClick={smash}>
                  Yes, smash it
                </button>
                <button type="button" className="secondary" onClick={() => setConfirming(false)}>
                  Keep it
                </button>
              </div>
            </>
          ) : (
            <div className="foot-row">
              <button type="button" className="primary" onClick={onBack} disabled={gone}>
                ← Back to the shelf
              </button>
              <button type="button" className="secondary smash" onClick={() => setConfirming(true)} disabled={gone}>
                Smash it
              </button>
            </div>
          )}
          <p className="soon">Kiln seed {pot.result.seed}</p>
        </div>
      </aside>
    </>
  );
}

/** Rename in place: Enter or leaving the field keeps it, Escape forgets it. */
function NameEditor({ name, onDone }: { name: string; onDone(name: string | null): void }) {
  const [value, setValue] = useState(name);
  const done = useRef(false);
  const finish = (v: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(v);
  };
  return (
    <input
      className="name-input"
      aria-label="Pot name"
      value={value}
      maxLength={MAX_NAME_LENGTH}
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => finish(value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(value);
        else if (e.key === 'Escape') finish(null);
      }}
    />
  );
}
