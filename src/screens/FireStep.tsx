import { useEffect, useMemo, useRef, useState } from 'react';
import { CrowSay } from '../components/CrowSay';
import { getGlaze, rawCss } from '../glaze/glazes';
import type { GlazeSurface } from '../glaze/surface';
import { KILN_CHATTER } from '../kiln/crow';
import { firePot, type Firing } from '../kiln/kiln';
import { makeRng, mixSeed, newSeed, pick } from '../lib/random';
import { getPreset } from '../pot/presets';
import { sampleProfile, type Profile } from '../pot/profile';
import type { PotState } from '../state/potReducer';
import { throwingOf } from '../pot/rings';

const PEAK_C = 1260;

/** Timeline, as fractions of the firing. */
const LOADED = 0.12;
const SHUT = 0.22;
const PEAK = 0.84;

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * The firing: the pot goes in, the door shuts, the gauge climbs, the crow talks.
 * The actual baking runs alongside in short slices; whichever finishes last ends it.
 */
export function FireStep({
  state,
  surface,
  onFired,
}: {
  state: PotState;
  surface: GlazeSurface;
  onFired(f: Firing): void;
}) {
  const params = useMemo(() => new URLSearchParams(location.search), []);
  const seed = useMemo(() => {
    const s = Number(params.get('seed'));
    return Number.isFinite(s) && s > 0 ? s : newSeed();
  }, [params]);
  const reduced = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const duration = reduced ? 2400 : 5600;

  const [t, setT] = useState(0); // 0..1 through the firing
  const [baked, setBaked] = useState(0); // 0..1 progress of the actual work
  const done = useRef<Firing | null>(null);
  const onFiredRef = useRef(onFired);
  onFiredRef.current = onFired;

  useEffect(() => {
    const ctrl = new AbortController();
    let raf = 0;
    let finished = false;
    const start = performance.now();
    firePot(surface, {
      seed,
      shape: state.presetId,
      shaped: state.shaped,
      throwing: throwingOf(state.rings),
      force: params.get('kiln') ?? '',
      signal: ctrl.signal,
      onProgress: setBaked,
    })
      .then((f) => {
        done.current = f;
      })
      .catch((e) => {
        if (e?.name !== 'AbortError') throw e;
      });
    const tick = (now: number) => {
      const p = clamp01((now - start) / duration);
      setT(p);
      if (p >= 1 && done.current && !finished) {
        finished = true;
        onFiredRef.current(done.current);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      ctrl.abort();
      cancelAnimationFrame(raf);
    };
    // The firing runs once per mount; state is read at the moment it starts.
  }, []);

  const heatT = clamp01((t - SHUT) / (PEAK - SHUT));
  const cooling = clamp01((t - PEAK) / (1 - PEAK));
  const temp = Math.round(20 + (PEAK_C - 20) * easeInOut(heatT) - 90 * cooling);
  const heat = clamp01((temp - 20) / (PEAK_C - 20));
  const load = clamp01(t / LOADED);
  const door = clamp01((t - LOADED) / (SHUT - LOADED));

  const chatter = useMemo(() => {
    const rng = makeRng(mixSeed(seed, 0x63686174));
    return [pick(rng, KILN_CHATTER.loading), pick(rng, KILN_CHATTER.climbing), pick(rng, KILN_CHATTER.peak)];
  }, [seed]);
  const line = t < SHUT ? chatter[0] : t < 0.58 ? chatter[1] : chatter[2];
  const status =
    t < LOADED ? 'Loading the kiln' : t < SHUT ? 'Door shut' : t < PEAK ? 'Climbing' : t < 1 || !done.current ? 'Cooling' : 'Opening';

  const glazes = [...new Set(state.decorations.present.map((d) => d.glaze))];
  const potColour = glazes.length ? rawCss(glazes[glazes.length - 1]) : '#b9805c';

  return (
    <>
      <section className="stage-wrap kiln-wrap" aria-label="The kiln" style={{ '--heat': heat } as React.CSSProperties}>
        <div className="candle-glow" aria-hidden="true" />
        <KilnScene profile={state.profile} potColour={potColour} load={load} door={door} heat={heat} />
        <CrowSay className="kiln-crow" line={line} key={line} />
      </section>

      <aside className="panel">
        <header className="panel-head">
          <h2>Firing</h2>
          <p className="hint" aria-live="polite">
            {status}…
          </p>
        </header>
        <Gauge temp={temp} />
        <div className="panel-block in-kiln">
          <h3>In the kiln</h3>
          <p>
            {getPreset(state.presetId).name}
            {state.shaped ? ', reshaped by hand' : ''}
          </p>
          {glazes.length ? (
            <ul className="raw-list">
              {glazes.map((g) => (
                <li key={g}>
                  <span className="dot" style={{ background: rawCss(g) }} />
                  {getGlaze(g).name}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No glaze at all. Brave.</p>
          )}
        </div>
        <div className="panel-foot">
          <div className="bake-bar" aria-hidden="true">
            <span style={{ width: `${Math.round(baked * 100)}%` }} />
          </div>
          <p className="soon">Kiln seed {seed}</p>
        </div>
      </aside>
    </>
  );
}

/** Temperature dial: 0–1300 °C. */
function Gauge({ temp }: { temp: number }) {
  const frac = clamp01(temp / 1300);
  const a = Math.PI * (1 - frac);
  const nx = 60 + 44 * Math.cos(a);
  const ny = 62 - 44 * Math.sin(a);
  return (
    <div className="panel-block gauge" role="img" aria-label={`Kiln temperature ${temp} degrees`}>
      <svg viewBox="0 0 120 72" aria-hidden="true">
        <defs>
          <linearGradient id="gauge-heat" x1="0" x2="1">
            <stop offset="0" stopColor="#5a3d2b" />
            <stop offset="0.55" stopColor="#c2501e" />
            <stop offset="0.85" stopColor="#f2a65a" />
            <stop offset="1" stopColor="#fff2c8" />
          </linearGradient>
        </defs>
        <path d="M10 62 A50 50 0 0 1 110 62" fill="none" stroke="#2a1d16" strokeWidth="10" strokeLinecap="round" />
        <path
          d="M10 62 A50 50 0 0 1 110 62"
          fill="none"
          stroke="url(#gauge-heat)"
          strokeWidth="10"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={`${frac} 1`}
        />
        <line x1="60" y1="62" x2={nx} y2={ny} stroke="#f3e6d0" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="60" cy="62" r="4" fill="#f3e6d0" />
      </svg>
      <div className="gauge-read">
        <span className="measure-num">{temp.toLocaleString('en')}</span>
        <span className="measure-unit">°C{temp > 1230 ? ' · cone 10' : ''}</span>
      </div>
    </div>
  );
}

/** The kiln itself, in SVG. Same viewBox proportions as the wheel stage. */
function KilnScene({
  profile,
  potColour,
  load,
  door,
  heat,
}: {
  profile: Profile;
  potColour: string;
  load: number;
  door: number;
  heat: number;
}) {
  const potPath = useMemo(() => {
    const s = sampleProfile(profile, 6);
    const k = 0.26;
    const right = Array.from(s.ys, (y, i) => `${(s.rs[i] * k).toFixed(1)},${(-y * k).toFixed(1)}`);
    const left = Array.from(s.ys, (y, i) => `${(-s.rs[i] * k).toFixed(1)},${(-y * k).toFixed(1)}`).reverse();
    return `M${right.join(' L')} L${left.join(' L')} Z`;
  }, [profile]);

  const potX = 200 - (1 - easeInOut(load)) * 190;
  const doorScale = 0.04 + 0.96 * easeInOut(door);
  const glow = `rgb(${Math.round(120 + 135 * heat)}, ${Math.round(40 + 190 * heat * heat)}, ${Math.round(20 + 180 * heat ** 4)})`;

  return (
    <svg className="kiln-scene" viewBox="0 0 400 466" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <defs>
        <pattern id="bricks" width="40" height="20" patternUnits="userSpaceOnUse">
          <rect width="40" height="20" fill="#6b3324" />
          <path d="M0 0.5H40M0 10.5H40M10 0V10M30 10V20" className="mortar" strokeWidth="1.6" />
        </pattern>
        <linearGradient id="kiln-shade" x1="0" x2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.45" />
          <stop offset="0.35" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.55" />
        </linearGradient>
        <radialGradient id="peep-halo">
          <stop offset="0" stopColor={glow} stopOpacity="0.9" />
          <stop offset="1" stopColor={glow} stopOpacity="0" />
        </radialGradient>
        <radialGradient id="mouth">
          <stop offset="0" stopColor={glow} stopOpacity={0.15 + 0.8 * heat} />
          <stop offset="1" stopColor="#120a06" />
        </radialGradient>
        <clipPath id="door-hole">
          <path d="M145 392V262a55 55 0 0 1 110 0V392Z" />
        </clipPath>
      </defs>

      <ellipse cx="200" cy="404" rx="170" ry="22" fill="#000" opacity="0.45" />

      {/* Chimney and smoke */}
      <rect x="252" y="72" width="34" height="80" fill="url(#bricks)" />
      <rect x="248" y="66" width="42" height="10" fill="#3a2016" />
      <g className="smoke" style={{ opacity: door > 0.9 ? 0.25 + 0.5 * heat : 0 }}>
        <circle cx="269" cy="58" r="10" />
        <circle cx="275" cy="58" r="13" />
        <circle cx="264" cy="58" r="9" />
      </g>

      {/* Body: a brick dome */}
      <path d="M80 400V200Q80 120 200 116Q320 120 320 200V400Z" fill="url(#bricks)" />
      <path d="M80 400V200Q80 120 200 116Q320 120 320 200V400Z" fill="url(#kiln-shade)" />
      <path
        d="M80 400V200Q80 120 200 116Q320 120 320 200V400Z"
        fill="none"
        stroke={glow}
        strokeOpacity={heat * 0.5}
        strokeWidth="3"
        className="kiln-seam"
      />
      <rect x="70" y="396" width="260" height="16" rx="4" fill="#2a1a12" />

      {/* Inside, behind the door */}
      <path d="M145 392V262a55 55 0 0 1 110 0V392Z" fill="url(#mouth)" />
      <g clipPath="url(#door-hole)">
        <rect x="145" y="376" width="110" height="16" fill="#3a2418" />
      </g>
      {/* The pot rides in on the shelf */}
      <g transform={`translate(${potX} 376)`}>
        <path d={potPath} fill={potColour} stroke="#2a1d16" strokeWidth="1.2" />
      </g>
      {/* Loading shelf outside the door */}
      <rect x="10" y="376" width="140" height="6" rx="2" fill="#4a3022" opacity={1 - door} />

      {/* The door swings shut on its left hinge */}
      <g transform={`translate(145 0) scale(${doorScale} 1) translate(-145 0)`}>
        <path d="M145 392V262a55 55 0 0 1 110 0V392Z" fill="#2b2522" stroke="#14100e" strokeWidth="3" />
        <path d="M153 386V264a47 47 0 0 1 94 0V386Z" fill="none" stroke="#463c37" strokeWidth="2" />
        {[160, 240].flatMap((x) => [290, 340, 378].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.4" fill="#5b504a" />))}
        <rect x="236" y="320" width="12" height="26" rx="4" fill="#5b504a" />
        {/* Peephole */}
        <circle cx="200" cy="286" r="26" fill="url(#peep-halo)" opacity={door > 0.5 ? heat : 0} className="peep-halo" />
        <circle cx="200" cy="286" r="8" fill={door > 0.5 ? glow : '#120a06'} stroke="#14100e" strokeWidth="2.5" className="peep" />
      </g>
    </svg>
  );
}
