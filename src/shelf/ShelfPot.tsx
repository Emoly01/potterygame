import { useEffect, useRef, useState } from 'react';
import { badgeLabel } from '../components/PotFacts';
import type { FiredTextures } from '../kiln/kiln';
import { hash2 } from '../lib/random';
import { SIN_T } from '../pot/view';
import type { ShelvedPot } from '../state/potReducer';
import { clayPlaceholder, getThumb } from './library';
import { MiniPot } from './miniPot';

/** Turns per second while a pot spins on the shelf. */
const SPIN = 0.22;

interface Props {
  pot: ShelvedPot;
  /** CSS px per world unit, shared by the whole shelf so pots keep their real sizes. */
  scale: number;
  signal: AbortSignal;
  onOpen(): void;
}

/** One pot standing on the shelf, with its name tag. Spins on hover, focus or press. */
export function ShelfPot({ pot, scale, signal, onOpen }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);
  const [tex, setTex] = useState<FiredTextures | null>(null);
  const [spinning, setSpinning] = useState(false);
  const mini = useRef<MiniPot | null>(null);
  // Each pot faces a different way on the shelf.
  const rotation = useRef(hash2(pot.result.seed, pot.id.length, 0x5e1f));
  if (mini.current === null) mini.current = new MiniPot(pot.profile, pot.rings);

  // Only fetch (or re-fire) a pot's look once it scrolls near the view.
  useEffect(() => {
    const el = btnRef.current!;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setVisible(true), {
      rootMargin: '200px',
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let live = true;
    getThumb(pot, signal).then(
      (t) => live && setTex(t),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [visible, pot, signal]);

  // Draw: once when still, every frame while spinning.
  useEffect(() => {
    const canvas = canvasRef.current!;
    const m = mini.current!;
    const ctx = canvas.getContext('2d')!;
    const textures = tex ?? clayPlaceholder();
    let raf = 0;
    let last = performance.now();
    const paint = (now: number, steady: boolean) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(rect.width * dpr);
      const h = Math.round(rect.height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);
      m.draw(ctx, textures, {
        cx: rect.width / 2,
        baseY: rect.height - m.footRadius * SIN_T * scale - 2,
        scale,
        dpr,
        rotation: rotation.current,
        time: now / 1000,
        steady,
      });
    };
    if (spinning) {
      const frame = (now: number) => {
        rotation.current -= SPIN * Math.min(0.05, (now - last) / 1000);
        last = now;
        paint(now, false);
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    } else {
      paint(performance.now(), true);
      m.release();
    }
    const ro = new ResizeObserver(() => !spinning && (paint(performance.now(), true), m.release()));
    ro.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [tex, spinning, scale]);

  useEffect(() => () => mini.current?.release(), []);

  const rare = pot.result.badges.length > 0;
  const label = [pot.name, pot.favorite && 'favorite', ...pot.result.badges.map(badgeLabel)].filter(Boolean).join(', ');

  return (
    <button
      ref={btnRef}
      type="button"
      className={`shelf-pot ${tex ? '' : 'is-cooling'} ${pot.result.curse ? `curse-${pot.result.curse}` : ''}`}
      aria-label={label}
      onClick={onOpen}
      onPointerEnter={(e) => e.pointerType !== 'touch' && setSpinning(true)}
      onPointerLeave={() => setSpinning(false)}
      onPointerDown={(e) => e.pointerType === 'touch' && setSpinning(true)}
      onPointerCancel={() => setSpinning(false)}
      onFocus={(e) => e.currentTarget.matches(':focus-visible') && setSpinning(true)}
      onBlur={() => setSpinning(false)}
    >
      <canvas ref={canvasRef} className="shelf-pot-canvas" aria-hidden="true" />
      <span className="tag" aria-hidden="true">
        {pot.favorite && <span className="tag-fav">★</span>}
        <span className="tag-name">{pot.name}</span>
        {rare && <span className="tag-rare">✦</span>}
      </span>
    </button>
  );
}
