import { css, getGlaze, type GlazeId } from '../glaze/glazes';
import { COMBOS } from '../kiln/combos';
import type { KilnEvent } from '../kiln/events';
import { throwingOf } from '../pot/rings';
import type { FiredPot } from '../state/potReducer';

const EVENT_LABELS: Record<KilnEvent, string> = {
  crackle: 'Crackle',
  drips: 'Drips',
  speckle: 'Speckle',
  pinholes: 'Pinholes',
};

const CURSE_LABELS = { glow: 'it glows', whispering: 'it whispers', cold: 'cold to the touch' } as const;

/** What a badge id is called: 'crow', a rare glaze's name, or a rare combo id. */
export function badgeLabel(b: string): string {
  return b === 'crow' ? 'The Crow Got In' : (COMBOS.find((c) => c.id === b)?.name ?? b);
}

export function Badges({ badges }: { badges: readonly string[] }) {
  if (badges.length === 0) return null;
  return (
    <p className="badges">
      {badges.map((b) => (
        <span key={b} className="badge">
          ✦ {badgeLabel(b)}
        </span>
      ))}
    </p>
  );
}

/** Raw glazes and what they fired to, the combos that formed, and the kiln's events. */
export function PotFacts({ pot }: { pot: FiredPot }) {
  const r = pot.result;
  const glazes = [...new Set(pot.decorations.map((d) => d.glaze))] as GlazeId[];
  const combos = COMBOS.filter((c) => r.combos.includes(c.id));
  const throwing = throwingOf(pot.rings);
  return (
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
      {(r.events.length > 0 || r.curse || throwing) && (
        <p className="events">
          {throwing && <span className="chip">{throwing === 'rippled' ? 'Deep throwing rings' : 'Glass-smooth walls'}</span>}
          {r.events.map((e) => (
            <span key={e} className="chip">
              {EVENT_LABELS[e]}
            </span>
          ))}
          {r.curse && <span className="chip cursed">The Crow Got In: {CURSE_LABELS[r.curse]}</span>}
        </p>
      )}
    </div>
  );
}
