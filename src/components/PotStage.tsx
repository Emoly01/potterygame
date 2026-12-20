import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { buildPotGeometry, type PotGeometry } from '../pot/geometry';
import { radiusAt, sampleProfile, type Profile, type SampledProfile } from '../pot/profile';
import { composePot } from '../pot/render';
import type { SurfaceTexture } from '../pot/texture';
import {
  COS_T,
  IDLE_SPIN,
  SIN_T,
  WHEEL_R,
  WHEEL_THICKNESS,
  computeLayout,
  toScreen,
  type StageLayout,
} from '../pot/view';

export interface PotStageHandle {
  /** Spin the pot by a number of turns, eased over a moment. */
  nudge(turns: number): void;
}

interface Props {
  profile: Profile;
  texture: SurfaceTexture;
  /** Show and enable the shaping handles. */
  editable: boolean;
  onMoveHandle(index: number, r: number, height?: number): void;
  ref?: Ref<PotStageHandle>;
}

type Drag =
  | { mode: 'handle'; pointerId: number; index: number }
  | { mode: 'rotate'; pointerId: number; lastX: number; lastT: number; radius: number; vel: number };

/** Largest render scale (buffer px per world unit); keeps big screens fast. */
const MAX_BUFFER_SCALE = 2.6;
/** Resolution factor while a handle is being dragged, so reshaping stays smooth. */
const DRAG_RES = 0.5;

export function PotStage({ profile, texture, editable, onMoveHandle, ref }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Everything the animation loop reads lives in refs so React renders never restart it.
  const profileRef = useRef(profile);
  const textureRef = useRef(texture);
  const editableRef = useRef(editable);
  const onMoveRef = useRef(onMoveHandle);
  profileRef.current = profile;
  textureRef.current = texture;
  editableRef.current = editable;
  onMoveRef.current = onMoveHandle;

  const spin = useRef({ rotation: 0, vel: IDLE_SPIN, nudge: 0 });
  const drag = useRef<Drag | null>(null);
  const hover = useRef<number | null>(null);
  const bigHandles = useRef(false);
  const layoutRef = useRef<StageLayout>({ scale: 1, originX: 0, originY: 0 });
  const sampledRef = useRef<{ profile: Profile; sampled: SampledProfile } | null>(null);

  useImperativeHandle(ref, () => ({
    nudge(turns: number) {
      spin.current.nudge += turns;
    },
  }));

  const getSampled = (): SampledProfile => {
    const p = profileRef.current;
    if (sampledRef.current?.profile !== p) {
      sampledRef.current = { profile: p, sampled: sampleProfile(p, 0.5) };
    }
    return sampledRef.current.sampled;
  };

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const potCanvas = document.createElement('canvas');
    const potCtx = potCanvas.getContext('2d')!;
    let geo: PotGeometry | null = null;
    let geoKey: { profile: Profile; scale: number } | null = null;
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

      // Spin: drag sets velocity directly; otherwise ease back to the idle spin.
      if (drag.current?.mode !== 'rotate') {
        st.vel += (IDLE_SPIN - st.vel) * (1 - Math.exp(-dt * 2.2));
        st.rotation += st.vel * dt;
      }
      if (st.nudge !== 0) {
        const step = st.nudge * (1 - Math.exp(-dt * 9));
        st.rotation += step;
        st.nudge -= step;
        if (Math.abs(st.nudge) < 1e-4) st.nudge = 0;
      }

      const l = layoutRef.current;
      const sampled = getSampled();
      const profileNow = profileRef.current;
      // Render a little above screen resolution (cheap anti-aliasing), but while a
      // handle is being pulled, rebuild at about half that and sharpen on release.
      const fullScale = Math.min(MAX_BUFFER_SCALE, l.scale * Math.max(1.5, Math.min(dpr, 2)));
      const shaping = drag.current?.mode === 'handle';
      const scale = shaping ? Math.max(1, fullScale * DRAG_RES) : fullScale;
      if (!geo || geoKey?.profile !== profileNow || Math.abs(geoKey.scale - scale) > 0.01) {
        geo = buildPotGeometry(sampleProfile(profileNow, Math.max(0.5, 1.3 / scale)), scale);
        geoKey = { profile: profileNow, scale };
        potCanvas.width = geo.width;
        potCanvas.height = geo.height;
        image = potCtx.createImageData(geo.width, geo.height);
      }
      composePot(geo, textureRef.current, image!, { rotation: st.rotation, gloss: 0 });
      potCtx.putImageData(image!, 0, 0);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      drawWheel(ctx, l, st.rotation, sampled.rs[0]);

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
      if (editableRef.current) {
        drawHandles(ctx, l, profileRef.current, hover.current, drag.current, bigHandles.current);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  // ---- Pointer input: mouse, touch and stylus all arrive here. ----

  const localPoint = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const hitHandle = (px: number, py: number, touch: boolean): number | null => {
    if (!editableRef.current) return null;
    const l = layoutRef.current;
    const reach = touch ? 30 : 18;
    let best: number | null = null;
    let bestD = reach;
    profileRef.current.points.forEach((pt, i) => {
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

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drag.current) return; // one finger at a time
    const touch = e.pointerType === 'touch';
    bigHandles.current = touch;
    const { x, y } = localPoint(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus({ preventScroll: true });
    const index = hitHandle(x, y, touch);
    if (index !== null) {
      drag.current = { mode: 'handle', pointerId: e.pointerId, index };
      e.currentTarget.style.cursor = 'grabbing';
      return;
    }
    // Anywhere else: grab the pot and turn it. The grab radius is the pot's radius
    // at that height, so the surface follows your finger.
    const l = layoutRef.current;
    const worldY = (l.originY - y) / l.scale / COS_T;
    const radius = Math.max(40, radiusAt(getSampled(), worldY));
    drag.current = { mode: 'rotate', pointerId: e.pointerId, lastX: x, lastT: e.timeStamp, radius, vel: 0 };
    spin.current.nudge = 0;
    e.currentTarget.style.cursor = 'grabbing';
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = localPoint(e);
    const d = drag.current;
    const l = layoutRef.current;
    if (!d) {
      const h = hitHandle(x, y, e.pointerType === 'touch');
      hover.current = h;
      e.currentTarget.style.cursor = h === null ? 'grab' : h === profileRef.current.points.length - 1 ? 'move' : 'ew-resize';
      return;
    }
    if (d.pointerId !== e.pointerId) return;
    if (d.mode === 'handle') {
      const r = Math.abs(x - l.originX) / l.scale;
      const isLip = d.index === profileRef.current.points.length - 1;
      const height = isLip ? (l.originY - y) / l.scale / COS_T : undefined;
      onMoveRef.current(d.index, r, height);
    } else {
      const dx = (x - d.lastX) / l.scale;
      const turns = -dx / (2 * Math.PI * d.radius);
      spin.current.rotation += turns;
      const dt = Math.max(1, e.timeStamp - d.lastT) / 1000;
      d.vel = d.vel * 0.6 + (turns / dt) * 0.4;
      d.lastX = x;
      d.lastT = e.timeStamp;
    }
  };

  const endDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (d.mode === 'rotate') {
      // Fling: keep the release speed (within reason) and let it settle back to idle.
      const stale = e.timeStamp - d.lastT > 80;
      spin.current.vel = stale ? 0 : Math.max(-2, Math.min(2, d.vel));
    }
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    e.currentTarget.style.cursor = 'grab';
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') spin.current.nudge += 1 / 12;
    else if (e.key === 'ArrowRight') spin.current.nudge -= 1 / 12;
    else return;
    e.preventDefault();
  };

  return (
    <canvas
      ref={canvasRef}
      className="pot-stage"
      tabIndex={0}
      aria-label="Pot on the wheel. Drag the handles to shape it, drag the pot to turn it, or use the left and right arrow keys."
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={() => {
        if (!drag.current) hover.current = null;
      }}
      onKeyDown={onKeyDown}
    />
  );
}

// ---- Drawing helpers ----

function drawWheel(ctx: CanvasRenderingContext2D, l: StageLayout, rotation: number, footR: number) {
  const cx = l.originX;
  const cy = l.originY;
  const rx = WHEEL_R * l.scale;
  const ry = WHEEL_R * SIN_T * l.scale;
  const t = WHEEL_THICKNESS * l.scale;

  // Pedestal under the head.
  ctx.fillStyle = '#1c1410';
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.32, cy + t);
  ctx.lineTo(cx + rx * 0.32, cy + t);
  ctx.lineTo(cx + rx * 0.5, cy + ry + t + 28 * l.scale);
  ctx.lineTo(cx - rx * 0.5, cy + ry + t + 28 * l.scale);
  ctx.closePath();
  ctx.fill();

  // Edge of the wheel head.
  const side = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
  side.addColorStop(0, '#2b1e16');
  side.addColorStop(0.35, '#5a3d2b');
  side.addColorStop(1, '#24180f');
  ctx.fillStyle = side;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI);
  ctx.ellipse(cx, cy + t, rx, ry, 0, Math.PI, 0, true);
  ctx.closePath();
  ctx.fill();

  // Top face.
  const top = ctx.createRadialGradient(cx - rx * 0.3, cy - ry * 0.6, rx * 0.05, cx, cy, rx);
  top.addColorStop(0, '#8a6448');
  top.addColorStop(0.7, '#5e412e');
  top.addColorStop(1, '#3e2a1e');
  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Turned rings.
  ctx.strokeStyle = 'rgba(30, 18, 10, 0.28)';
  ctx.lineWidth = 1;
  for (const k of [0.35, 0.62, 0.86]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * k, ry * k, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Slip smudges that ride round with the pot, so you can see it spin.
  for (let i = 0; i < 7; i++) {
    const a = 2 * Math.PI * (i / 7 + 0.13 * Math.sin(i * 2.7) - rotation);
    const rr = WHEEL_R * (0.72 + 0.16 * Math.sin(i * 1.9));
    const p = toScreen(l, rr * Math.sin(a), 0, rr * Math.cos(a));
    ctx.fillStyle = `rgba(214, 170, 130, ${0.16 + 0.08 * Math.cos(i)})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, (5 + (i % 3) * 3) * l.scale, (2 + (i % 2)) * l.scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Contact shadow under the foot.
  const sr = footR * 1.35 * l.scale;
  const sh = ctx.createRadialGradient(cx, cy, 0, cx, cy, sr);
  sh.addColorStop(0, 'rgba(10, 5, 2, 0.55)');
  sh.addColorStop(1, 'rgba(10, 5, 2, 0)');
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, SIN_T);
  ctx.translate(-cx, -cy);
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.arc(cx, cy, sr, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A pale line round the lip so the clay reads as having thickness. */
function drawRim(ctx: CanvasRenderingContext2D, l: StageLayout, s: SampledProfile) {
  const rTop = s.rs[s.rs.length - 1];
  const c = toScreen(l, 0, s.height);
  ctx.strokeStyle = 'rgba(244, 214, 184, 0.55)';
  ctx.lineWidth = Math.max(1.2, 2.2 * l.scale);
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, rTop * l.scale, rTop * SIN_T * l.scale, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawHandles(
  ctx: CanvasRenderingContext2D,
  l: StageLayout,
  profile: Profile,
  hover: number | null,
  drag: Drag | null,
  big: boolean,
) {
  const pts = profile.points;
  const active = drag?.mode === 'handle' ? drag.index : null;

  // Faint guide through the handles on each side.
  ctx.save();
  ctx.setLineDash([4, 5]);
  ctx.strokeStyle = 'rgba(255, 217, 160, 0.35)';
  ctx.lineWidth = 1;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    pts.forEach((pt, i) => {
      const p = toScreen(l, side * pt.r, pt.y);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
  }
  ctx.restore();

  const base = big ? 10 : 7;
  pts.forEach((pt, i) => {
    const isLip = i === pts.length - 1;
    const lit = i === active || i === hover;
    for (const side of [-1, 1]) {
      const p = toScreen(l, side * pt.r, pt.y);
      const rad = base + (lit ? 2.5 : 0);
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fillStyle = i === active ? '#e8833a' : lit ? '#ffe2b8' : 'rgba(243, 230, 208, 0.92)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#2a1d16';
      ctx.stroke();
      if (isLip) {
        // The lip handle also sets the height: give it an up/down mark.
        ctx.strokeStyle = i === active ? '#2a1d16' : '#8a4a22';
        ctx.lineWidth = 1.6;
        const a = rad * 0.5;
        ctx.beginPath();
        ctx.moveTo(p.x - a * 0.7, p.y - a * 0.3);
        ctx.lineTo(p.x, p.y - a);
        ctx.lineTo(p.x + a * 0.7, p.y - a * 0.3);
        ctx.moveTo(p.x - a * 0.7, p.y + a * 0.3);
        ctx.lineTo(p.x, p.y + a);
        ctx.lineTo(p.x + a * 0.7, p.y + a * 0.3);
        ctx.stroke();
      }
    }
  });
}
