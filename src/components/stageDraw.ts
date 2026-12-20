import { dipEdge, type Dip } from '../glaze/decorations';
import { radiusAt, type Profile, type SampledProfile } from '../pot/profile';
import { COS_T, SIN_T, WHEEL_R, WHEEL_THICKNESS, toScreen, type StageLayout } from '../pot/view';

export function drawWheel(ctx: CanvasRenderingContext2D, l: StageLayout, rotation: number, footR: number) {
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
export function drawRim(ctx: CanvasRenderingContext2D, l: StageLayout, s: SampledProfile) {
  const rTop = s.rs[s.rs.length - 1];
  const c = toScreen(l, 0, s.height);
  ctx.strokeStyle = 'rgba(244, 214, 184, 0.55)';
  ctx.lineWidth = Math.max(1.2, 2.2 * l.scale);
  ctx.beginPath();
  ctx.ellipse(c.x, c.y, rTop * l.scale, rTop * SIN_T * l.scale, 0, 0, Math.PI * 2);
  ctx.stroke();
}

export function drawHandles(
  ctx: CanvasRenderingContext2D,
  l: StageLayout,
  profile: Profile,
  hover: number | null,
  active: number | null,
  big: boolean,
) {
  const pts = profile.points;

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

/**
 * The dip line as it will land: a ring round the pot at the dip's edge, bright where it
 * faces you and faint where it goes round the back.
 */
export function drawDipPreview(
  ctx: CanvasRenderingContext2D,
  l: StageLayout,
  s: SampledProfile,
  dip: Dip,
  rotation: number,
  colour: string,
) {
  const N = 180;
  const pts: { x: number; y: number; front: boolean }[] = [];
  for (let k = 0; k <= N; k++) {
    const u = k / N;
    const v = Math.max(0, Math.min(1, dipEdge(dip, u)));
    const y = v * s.height;
    const r = radiusAt(s, y);
    const theta = 2 * Math.PI * (u - rotation);
    const p = toScreen(l, r * Math.sin(theta), y, r * Math.cos(theta));
    const dr = (radiusAt(s, y + 1) - radiusAt(s, y - 1)) / 2;
    pts.push({ ...p, front: Math.cos(theta) * COS_T - dr * SIN_T > 0 });
  }
  ctx.save();
  ctx.lineCap = 'round';
  for (const front of [false, true]) {
    ctx.beginPath();
    let open = false;
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1];
      const b = pts[k];
      if (a.front === front && b.front === front) {
        if (!open) ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        open = true;
      } else open = false;
    }
    if (front) {
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(23, 17, 14, 0.6)';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = colour;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else {
      ctx.setLineDash([3, 5]);
      ctx.strokeStyle = 'rgba(255, 217, 160, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** The banding brush, resting against the turning pot. */
export function drawBrush(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, colour: string) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, Math.max(4, radius), 0, Math.PI * 2);
  ctx.fillStyle = colour;
  ctx.globalAlpha = 0.85;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ffd9a0';
  ctx.stroke();
  // Brush handle, angled away to the right.
  ctx.beginPath();
  ctx.moveTo(x + radius * 0.7, y - radius * 0.7);
  ctx.lineTo(x + radius + 34, y - radius - 34);
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#6b4a30';
  ctx.stroke();
  ctx.restore();
}
