import { useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type ReactNode } from 'react';
import { CrowSay } from '../components/CrowSay';
import type { GlazeSurface } from '../glaze/surface';
import { MAX_R } from '../pot/profile';
import type { PotAction, ShelvedPot } from '../state/potReducer';
import { ShelfDetail } from './ShelfDetail';
import { ShelfPot } from './ShelfPot';

/** World units a pot can need, upright: tallest pot plus both rim ellipses, with air. */
const TALLEST = 440;
const WIDEST = MAX_R * 2 + 16;

type Filter = 'all' | 'favorites';

interface Props {
  shelf: readonly ShelvedPot[];
  surface: GlazeSurface;
  dispatch: Dispatch<PotAction>;
  /** A message if the shelf couldn't be saved. */
  saveProblem: string | null;
  onBackToWheel(): void;
  backLabel: string;
}

/** The shelf room: every pot you kept, on candlelit planks. Tap one to look closer. */
export function ShelfScreen({ shelf, surface, dispatch, saveProblem, onBackToWheel, backLabel }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [smashed, setSmashed] = useState<string | null>(null);
  // Re-firings for this visit stop when you leave the shelf. (Made in the effect, so
  // StrictMode's practice unmount can't leave it aborted.)
  const [signal, setSignal] = useState<AbortSignal | null>(null);
  useEffect(() => {
    const ctl = new AbortController();
    setSignal(ctl.signal);
    return () => ctl.abort();
  }, []);

  const favorites = shelf.filter((p) => p.favorite).length;
  // Newest first: the pot you just made is the one you want to see.
  const shown = useMemo(
    () => [...shelf].reverse().filter((p) => filter === 'all' || p.favorite),
    [shelf, filter],
  );
  const pot = selected ? shelf.find((p) => p.id === selected) : undefined;

  if (pot) {
    return (
      <ShelfDetail
        key={pot.id}
        pot={pot}
        surface={surface}
        dispatch={dispatch}
        onBack={() => setSelected(null)}
        onSmashed={(name) => {
          setSelected(null);
          setSmashed(name);
        }}
      />
    );
  }

  return (
    <section className="shelf-room" aria-label="Shelf">
      <header className="shelf-head">
        <div>
          <h2>The Shelf</h2>
          <p className="muted">
            {shelf.length === 0
              ? 'Nothing kept yet.'
              : `${shelf.length} ${shelf.length === 1 ? 'pot' : 'pots'}${favorites ? ` · ${favorites} ${favorites === 1 ? 'favorite' : 'favorites'}` : ''}`}
          </p>
        </div>
        {shelf.length > 0 && (
          <div className="segmented shelf-filter" role="radiogroup" aria-label="Show">
            {(['all', 'favorites'] as const).map((f) => (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={filter === f}
                onClick={() => setFilter(f)}
              >
                {f === 'all' ? 'All' : '★ Favorites'}
              </button>
            ))}
          </div>
        )}
        <button type="button" className="secondary" onClick={onBackToWheel}>
          {backLabel}
        </button>
      </header>

      {saveProblem && <p className="save-problem">{saveProblem}</p>}
      {smashed && (
        <CrowSay
          className="shelf-crow"
          line={`${smashed}: gone. More room for the next one. I’ll keep a shard.`}
        />
      )}

      {shelf.length === 0 ? (
        <div className="shelf-empty">
          <CrowSay line="An empty shelf. Very minimalist. Very sad. Go make something." />
          <Planks />
        </div>
      ) : shown.length === 0 ? (
        <div className="shelf-empty">
          <CrowSay line="No favorites yet. Picky. I like that." />
          <Planks />
        </div>
      ) : (
        <ShelfGrid>
          {(scale) =>
            signal &&
            shown.map((p) => (
              <ShelfPot key={p.id} pot={p} scale={scale} signal={signal} onOpen={() => setSelected(p.id)} />
            ))
          }
        </ShelfGrid>
      )}
    </section>
  );
}

/** The planks, and the pot scale that fits their cells (shared, so a mug stays smaller than a vase). */
function ShelfGrid({ children }: { children(scale: number): ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () => {
      const cs = getComputedStyle(el);
      const cellW = parseFloat(cs.getPropertyValue('--cell-w'));
      const potH = parseFloat(cs.getPropertyValue('--pot-h'));
      setScale(Math.min(potH / TALLEST, cellW / WIDEST));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className="shelf-grid">
      {scale > 0 && children(scale)}
    </div>
  );
}

function Planks() {
  return <div className="shelf-grid" aria-hidden="true" />;
}
