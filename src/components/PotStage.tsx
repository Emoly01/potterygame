import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import {
  BAND_WIDTHS,
  STAMP_SIZE,
  dipFromLine,
  newSeed,
  wrap01,
  type Band,
  type BandSize,
  type Decoration,
  type Dip,
  type StampShape,
  type Tool,
} from '../glaze/decorations';
import { rawCss, type GlazeId } from '../glaze/glazes';
import type { GlazeSurface } from '../glaze/surface';
import { buildPotGeometry, type PotGeometry } from '../pot/geometry';
import { radiusAt, sampleProfile, type Profile, type SampledProfile } from '../pot/profile';
import type { FiredTextures } from '../kiln/kiln';
import { composePot } from '../pot/render';
import { STOPPED, applyRings, wheelTurnsPerSecond, type Rings } from '../pot/rings';
import { COS_T, IDLE_SPIN, computeLayout, toScreen, type StageLayout } from '../pot/view';
import { drawBrush, drawDipPreview, drawHandles, drawRim, drawWheel } from './stageDraw';

export interface PotStageHandle {
  /** Spin the pot by a number of turns, eased over a moment. */
  nudge(turns: number): void;
  /** A copy of the pot as drawn right now, and where it sits on the stage (CSS px). */
  snapshot(): { image: HTMLCanvasElement; x: number; y: number; w: number; h: number; floorY: number } | null;
}

interface Props {
  profile: Profile;
  /** Throwing rings (ridges up the wall). */
  rings: Rings;
  /** The pedal, 0–1: how fast the wheel turns while throwing. */
  wheelSpeed?: number;
  /** You grabbed the clay on a stopped wheel. */
  onStuck?(): void;
  surface: GlazeSurface;
  /** Fired textures to show instead of the raw surface (after the kiln). */
  fired?: FiredTextures | null;
  /** 'throw' shows the shaping handles; 'glaze' routes input to the glazing tool; 'view' only turns. */
  mode: 'throw' | 'glaze' | 'view';
  /** Hide the pot (the wheel keeps turning). */
  hidden?: boolean;
  tool: Tool;
  glaze: GlazeId;
  bandSize: BandSize;
  stamp: StampShape;
  onMoveHandle(index: number, r: number, height?: number): void;
  onDecorate(d: Decoration): void;
  ref?: Ref<PotStageHandle>;
}

/** A point on the pot under the pointer. onPot is false when it was guessed from height alone. */
interface SurfacePoint {
  u: number;
  v: number;
  onPot: boolean;
}

type Drag =
  | { mode: 'handle'; pointerId: number; index: number }
  | { mode: 'rotate'; pointerId: number; lastX: number; lastT: number; radius: number; vel: number }
  | { mode: 'dip'; pointerId: number; start: SurfacePoint; dip: Dip }
  | { mode: 'band'; pointerId: number; x: number; y: number; uStart: number; rotStart: number; band: Band; brushR: number }
  | { mode: 'stamp'; pointerId: number; x: number; y: number; t: number };

/** Largest render scale (buffer px per world unit); keeps big screens fast. */
const MAX_BUFFER_SCALE = 2.6;
/** Resolution factor while a handle is being dragged, so reshaping stays smooth. */
const DRAG_RES = 0.5;
/** How fast the wheel turns while a band is being painted (turns/s, same direction as idle). */
const BAND_SPIN = -0.6;
/** Movement (CSS px) that turns a stamp tap into a drag to rotate. */
const TAP_SLOP = 10;

export function PotStage(props: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Everything the animation loop and pointer handlers read lives in a ref,
  // so React renders never restart the loop.
  const live = useRef(props);
  live.current = props;

  const spin = useRef({ rotation: 0, vel: IDLE_SPIN, nudge: 0 });
  const drag = useRef<Drag | null>(null);
  const hover = useRef<number | null>(null);
  const bigHandles = useRef(false);
  const layoutRef = useRef<StageLayout>({ scale: 1, originX: 0, originY: 0 });
  const geoRef = useRef<PotGeometry | null>(null);
  const sampledRef = useRef<{ profile: Profile; sampled: SampledProfile } | null>(null);

  const potCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useImperativeHandle(props.ref, () => ({
    nudge(turns: number) {
      spin.current.nudge += turns;
    },
    snapshot() {
      const geo = geoRef.current;
      const src = potCanvasRef.current;
      if (!geo || !src) return null;
      const l = layoutRef.current;
      const image = document.createElement('canvas');
      image.width = src.width;
      image.height = src.height;
      image.getContext('2d')!.drawImage(src, 0, 0);
      return {
        image,
        x: l.originX + geo.left * l.scale,
        y: l.originY - geo.top * l.scale,
        w: (geo.width / geo.scale) * l.scale,
        h: (geo.height / geo.scale) * l.scale,
        floorY: l.originY,
      };
    },
  }));

  const getSampled = (): SampledProfile => {
    const p = live.current.profile;
    if (sampledRef.current?.profile !== p) {
      sampledRef.current = { profile: p, sampled: sampleProfile(p, 0.5) };
    }
    return sampledRef.current.sampled;
  };

  // Leaving glaze mode mid-stroke: drop the unfinished band.
  useEffect(() => {
    if (props.mode !== 'glaze' && drag.current?.mode === 'band') {
      props.surface.setPending(null);
      drag.current = null;
    }
  }, [props.mode, props.surface]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const potCanvas = document.createElement('canvas');
    potCanvasRef.current = potCanvas;
    const potCtx = potCanvas.getContext('2d')!;
    let geoKey: { profile: Profile; rings: Rings; scale: number } | null = null;
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let image: ImageData | null = null;
    let cssW = 0;
    let cssH = 0;
    let dpr = 1;
    let raf = 0;
    let last = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      cssW = Math.max(1, rect.width);
      cssH = Math.max(1, rect.height);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      layoutRef.current = computeLayout(cssW, cssH);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const st = spin.current;
      const d = drag.current;
      const p = live.current;

      // Spin: a rotate drag sets the angle directly; otherwise ease toward the wheel's
      // speed: idle, fast while banding, stopped while you line up a dip.
      if (d?.mode !== 'rotate') {
        // On the Throw step the pedal sets the speed (gently capped if you've asked
        // for less motion: the clay still feels the real speed).
        const pedal = Math.min(calm.matches ? 0.25 : Infinity, wheelTurnsPerSecond(p.wheelSpeed ?? 0));
        const idle = p.mode === 'throw' ? -pedal : IDLE_SPIN;
        const target = d?.mode === 'band' ? BAND_SPIN : d?.mode === 'dip' ? 0 : idle;
        const rate = d?.mode === 'band' ? 5 : d?.mode === 'dip' ? 6 : 2.2;
        st.vel += (target - st.vel) * (1 - Math.exp(-dt * rate));
        st.rotation += st.vel * dt;
      }
      if (st.nudge !== 0) {
        const step = st.nudge * (1 - Math.exp(-dt * 9));
        st.rotation += step;
        st.nudge -= step;
        if (Math.abs(st.nudge) < 1e-4) st.nudge = 0;
      }

      // The brush is still; the pot turns under it, so the stripe grows by however far
      // the wheel has turned since you pressed.
      if (d?.mode === 'band') {
        const turned = st.rotation - d.rotStart;
        const span = Math.min(1, Math.abs(turned));
        const u0 = turned < 0 ? wrap01(d.uStart + turned) : d.uStart;
        if (Math.abs(span - d.band.span) > 0.003 || (span === 1 && d.band.span !== 1)) {
          d.band = { ...d.band, u0, span };
          p.surface.setPending(d.band);
        }
      }

      const l = layoutRef.current;
      const sampled = getSampled();
      // Render a little above screen resolution (cheap anti-aliasing), but while a
      // handle is being pulled, rebuild at about half that and sharpen on release.
      const fullScale = Math.min(MAX_BUFFER_SCALE, l.scale * Math.max(1.5, Math.min(dpr, 2)));
      const scale = d?.mode === 'handle' ? Math.max(1, fullScale * DRAG_RES) : fullScale;
      let geo = geoRef.current;
      if (!geo || geoKey?.profile !== p.profile || geoKey.rings !== p.rings || Math.abs(geoKey.scale - scale) > 0.01) {
        const thrown = applyRings(sampleProfile(p.profile, Math.max(0.5, 1.3 / scale)), p.rings, scale);
        geo = buildPotGeometry(thrown, scale);
        geoRef.current = geo;
        geoKey = { profile: p.profile, rings: p.rings, scale };
        potCanvas.width = geo.width;
        potCanvas.height = geo.height;
        image = potCtx.createImageData(geo.width, geo.height);
      }
      const tex = p.mode === 'view' && p.fired ? p.fired : p.surface;
      composePot(geo, tex.outer, tex.inner, image!, { rotation: st.rotation, time: now / 1000 });
      potCtx.putImageData(image!, 0, 0);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      drawWheel(ctx, l, st.rotation, p.hidden ? 0 : sampled.rs[0]);
      if (!p.hidden) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(
          potCanvas,
          l.originX + geo.left * l.scale,
          l.originY - geo.top * l.scale,
          (geo.width / geo.scale) * l.scale,
          (geo.height / geo.scale) * l.scale,
        );
        drawRim(ctx, l, sampled);
      }

      if (p.mode === 'throw') {
        drawHandles(ctx, l, p.profile, hover.current, d?.mode === 'handle' ? d.index : null, bigHandles.current);
      } else if (d?.mode === 'dip') {
        drawDipPreview(ctx, l, sampled, d.dip, st.rotation, rawCss(d.dip.glaze));
      } else if (d?.mode === 'band') {
        drawBrush(ctx, d.x, d.y, d.brushR, rawCss(d.band.glaze));
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  // ---- Reading the pot under the pointer ----

  const localPoint = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  /** World height of the silhouette plane at a screen y. */
  const worldY = (py: number) => {
    const l = layoutRef.current;
    return (l.originY - py) / l.scale / COS_T;
  };

  /**
   * (u, v) on the pot under a CSS point. Reads the geometry buffer, so it lands on the
   * actual surface (curves, tilt and all). Off the pot, it falls back to the height
   * the point lines up with.
   */
  const surfaceAt = (px: number, py: number): SurfacePoint => {
    const l = layoutRef.current;
    const geo = geoRef.current;
    const rot = spin.current.rotation;
    if (geo) {
      const col = Math.floor(((px - l.originX) / l.scale - geo.left) * geo.scale);
      const row = Math.floor((geo.top - (l.originY - py) / l.scale) * geo.scale);
      if (col >= 0 && col < geo.width && row >= 0 && row < geo.height) {
        const i = row * geo.width + col;
        if (geo.kind[i] === 1) return { u: wrap01(geo.u[i] + rot), v: geo.v[i], onPot: true };
      }
    }
    const s = getSampled();
    const y = Math.max(0, Math.min(s.height, worldY(py)));
    const r = radiusAt(s, y);
    const sx = Math.max(-1, Math.min(1, (px - l.originX) / l.scale / r));
    return { u: wrap01(Math.asin(sx) / (2 * Math.PI) + rot), v: y / s.height, onPot: false };
  };

  /** Converts a size on the pot (world units) into (u, v) units at height v. */
  const surfaceScale = (v: number) => {
    const s = getSampled();
    const y = v * s.height;
    const r = radiusAt(s, y);
    const dr = (radiusAt(s, y + 1) - radiusAt(s, y - 1)) / 2;
    return { perU: 1 / (2 * Math.PI * r), perV: 1 / (s.height * Math.sqrt(1 + dr * dr)) };
  };

  const hitHandle = (px: number, py: number, touch: boolean): number | null => {
    if (live.current.mode !== 'throw') return null;
    const l = layoutRef.current;
    const reach = touch ? 30 : 18;
    let best: number | null = null;
    let bestD = reach;
    live.current.profile.points.forEach((pt, i) => {
      for (const side of [-1, 1]) {
        const p = toScreen(l, side * pt.r, pt.y);
        const d = Math.hypot(p.x - px, p.y - py);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    });
    return best;
  };

  const startRotate = (pointerId: number, x: number, y: number, t: number) => {
    const radius = Math.max(40, radiusAt(getSampled(), worldY(y)));
    drag.current = { mode: 'rotate', pointerId, lastX: x, lastT: t, radius, vel: 0 };
    spin.current.nudge = 0;
  };

  // ---- Pointer input: mouse, touch and stylus all arrive here. ----

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drag.current) return; // one finger at a time
    const p = live.current;
    const touch = e.pointerType === 'touch';
    bigHandles.current = touch;
    const { x, y } = localPoint(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus({ preventScroll: true });

    if (p.mode === 'throw') {
      const index = hitHandle(x, y, touch);
      if (index !== null) {
        drag.current = { mode: 'handle', pointerId: e.pointerId, index };
        if ((p.wheelSpeed ?? 0) < STOPPED) p.onStuck?.();
      } else startRotate(e.pointerId, x, y, e.timeStamp);
      return;
    }
    if (p.mode === 'view') {
      startRotate(e.pointerId, x, y, e.timeStamp);
      return;
    }

    switch (p.tool) {
      case 'turn':
        startRotate(e.pointerId, x, y, e.timeStamp);
        return;
      case 'dip': {
        const start = surfaceAt(x, y);
        drag.current = {
          mode: 'dip',
          pointerId: e.pointerId,
          start,
          dip: dipFromLine(p.glaze, start, start, newSeed()),
        };
        return;
      }
      case 'band': {
        const at = surfaceAt(x, y);
        const width = BAND_WIDTHS[p.bandSize];
        const band: Band = {
          kind: 'band',
          glaze: p.glaze,
          v: at.v,
          halfWidth: (width / 2) * surfaceScale(at.v).perV,
          u0: at.u,
          span: 0,
          seed: newSeed(),
        };
        drag.current = {
          mode: 'band',
          pointerId: e.pointerId,
          x,
          y,
          uStart: at.u,
          rotStart: spin.current.rotation,
          band,
          brushR: (width / 2) * layoutRef.current.scale,
        };
        spin.current.nudge = 0;
        return;
      }
      case 'stamp':
        drag.current = { mode: 'stamp', pointerId: e.pointerId, x, y, t: e.timeStamp };
        return;
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = localPoint(e);
    const d = drag.current;
    const l = layoutRef.current;
    const p = live.current;
    if (!d) {
      if (p.mode === 'throw') {
        const h = hitHandle(x, y, e.pointerType === 'touch');
        hover.current = h;
        e.currentTarget.style.cursor =
          h === null ? 'grab' : h === p.profile.points.length - 1 ? 'move' : 'ew-resize';
      } else {
        e.currentTarget.style.cursor = p.mode === 'view' || p.tool === 'turn' ? 'grab' : 'crosshair';
      }
      return;
    }
    if (d.pointerId !== e.pointerId) return;
    switch (d.mode) {
      case 'handle': {
        const r = Math.abs(x - l.originX) / l.scale;
        const isLip = d.index === p.profile.points.length - 1;
        p.onMoveHandle(d.index, r, isLip ? worldY(y) : undefined);
        return;
      }
      case 'rotate': {
        const dx = (x - d.lastX) / l.scale;
        const turns = -dx / (2 * Math.PI * d.radius);
        spin.current.rotation += turns;
        const dt = Math.max(1, e.timeStamp - d.lastT) / 1000;
        d.vel = d.vel * 0.6 + (turns / dt) * 0.4;
        d.lastX = x;
        d.lastT = e.timeStamp;
        return;
      }
      case 'dip':
        d.dip = dipFromLine(d.dip.glaze, d.start, surfaceAt(x, y), d.dip.seed);
        return;
      case 'stamp':
        // Moved too far for a tap: it's a drag, so turn the pot instead.
        if (Math.hypot(x - d.x, y - d.y) > TAP_SLOP) startRotate(e.pointerId, x, y, e.timeStamp);
        return;
      case 'band':
        return; // the brush stays where you put it
    }
  };

  const endDrag = (e: React.PointerEvent<HTMLCanvasElement>, cancelled: boolean) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const p = live.current;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);

    switch (d.mode) {
      case 'rotate': {
        // Fling: keep the release speed (within reason) and let it settle back to idle.
        const stale = e.timeStamp - d.lastT > 80;
        spin.current.vel = stale ? 0 : Math.max(-2, Math.min(2, d.vel));
        return;
      }
      case 'dip':
        if (!cancelled && d.dip.v < 0.995) p.onDecorate(d.dip);
        return;
      case 'band':
        // Kept even if the browser cancels the touch (long-press quirks): the stroke is real.
        if (d.band.span > 0.01) p.onDecorate(d.band);
        else p.surface.setPending(null);
        return;
      case 'stamp': {
        if (cancelled) return;
        const { x, y } = localPoint(e);
        const at = surfaceAt(x, y);
        if (!at.onPot) return;
        const sc = surfaceScale(at.v);
        // On a very thin neck, shrink the stamp rather than wrap it round.
        const shrink = Math.min(1, 0.3 / (STAMP_SIZE * sc.perU));
        p.onDecorate({
          kind: 'stamp',
          glaze: p.glaze,
          shape: p.stamp,
          u: at.u,
          v: at.v,
          w: STAMP_SIZE * sc.perU * shrink,
          h: STAMP_SIZE * sc.perV * shrink,
        });
        return;
      }
      case 'handle':
        return;
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') spin.current.nudge += 1 / 12;
    else if (e.key === 'ArrowRight') spin.current.nudge -= 1 / 12;
    else return;
    e.preventDefault();
  };

  const label =
    props.mode === 'throw'
      ? 'Pot on the wheel. Drag the handles to shape it, drag the pot to turn it, or use the left and right arrow keys.'
      : props.mode === 'glaze'
        ? 'Pot on the wheel, ready to glaze. Use the selected tool on the pot; left and right arrow keys turn it.'
        : 'The fired pot, turning on the wheel. Drag it or use the arrow keys to look all the way round.';

  return (
    <canvas
      ref={canvasRef}
      className="pot-stage"
      tabIndex={0}
      aria-label={label}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endDrag(e, false)}
      onPointerCancel={(e) => endDrag(e, true)}
      onPointerLeave={() => {
        if (!drag.current) hover.current = null;
      }}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
    />
  );
}
