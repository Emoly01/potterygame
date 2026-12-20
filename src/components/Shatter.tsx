import { useEffect, useRef } from 'react';
import type { PotStageHandle } from './PotStage';

type Snapshot = NonNullable<ReturnType<PotStageHandle['snapshot']>>;

interface Shard {
  poly: [number, number][]; // around (0, 0), in image px
  cx: number; // centre in image px
  cy: number;
  x: number; // position in CSS px
  y: number;
  vx: number;
  vy: number;
  a: number;
  va: number;
  landed: boolean;
}

/**
 * Smash! The pot's picture breaks into shards that fly, fall and skitter across
 * the wheel, with a puff of clay dust.
 */
export function Shatter({ snap, onDone }: { snap: Snapshot; onDone(): void }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;

    const img = snap.image;
    const k = snap.w / img.width; // CSS px per image px
    // Find the pot's real extent in the snapshot (it has transparent margins).
    const data = img.getContext('2d')!.getImageData(0, 0, img.width, img.height).data;
    let minX = img.width, maxX = 0, minY = img.height, maxY = 0;
    for (let y = 0; y < img.height; y += 2) {
      for (let x = 0; x < img.width; x += 2) {
        if (data[(y * img.width + x) * 4 + 3] > 0) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    // Impact low on the body; shards are wedges and rings around it.
    const ix = (minX + maxX) / 2 + (Math.random() - 0.5) * (maxX - minX) * 0.2;
    const iy = minY + (maxY - minY) * (0.55 + Math.random() * 0.2);
    const R = Math.hypot(Math.max(ix - minX, maxX - ix), Math.max(iy - minY, maxY - iy)) * 1.05;
    const angles: number[] = [];
    const nA = 11 + Math.floor(Math.random() * 4);
    for (let i = 0; i < nA; i++) angles.push(((i + 0.25 + Math.random() * 0.5) / nA) * Math.PI * 2);
    const rings = [0, R * 0.22, R * 0.5, R * 0.78, R * 1.2];
    const shards: Shard[] = [];
    const pt = (a: number, r: number, j: number): [number, number] => {
      const jr = r === 0 ? 0 : r * (1 + (Math.sin(a * 13.7 + j * 3.1) * 0.12));
      return [ix + Math.cos(a) * jr, iy + Math.sin(a) * jr];
    };
    for (let ri = 0; ri < rings.length - 1; ri++) {
      for (let ai = 0; ai < nA; ai++) {
        const a0 = angles[ai];
        const a1 = angles[(ai + 1) % nA] + (ai === nA - 1 ? Math.PI * 2 : 0);
        const pts = [pt(a0, rings[ri], ri), pt(a1, rings[ri], ri), pt(a1, rings[ri + 1], ri + 1), pt(a0, rings[ri + 1], ri + 1)];
        const cx = pts.reduce((s, p) => s + p[0], 0) / 4;
        const cy = pts.reduce((s, p) => s + p[1], 0) / 4;
        // Skip shards that are all empty margin.
        const sx = Math.round(cx), sy = Math.round(cy);
        if (sx < 0 || sy < 0 || sx >= img.width || sy >= img.height) continue;
        if (data[(sy * img.width + sx) * 4 + 3] === 0 && ri > 0) continue;
        const dirx = cx - ix;
        const diry = cy - iy;
        const len = Math.hypot(dirx, diry) || 1;
        const speed = 160 + Math.random() * 320;
        shards.push({
          poly: pts.map(([x, y]) => [x - cx, y - cy]),
          cx,
          cy,
          x: snap.x + cx * k,
          y: snap.y + cy * k,
          vx: (dirx / len) * speed + (Math.random() - 0.5) * 80,
          vy: (diry / len) * speed * 0.6 - 260 - Math.random() * 260,
          a: 0,
          va: (Math.random() - 0.5) * 9,
          landed: false,
        });
      }
    }
    const dust = Array.from({ length: 40 }, () => ({
      x: snap.x + ix * k,
      y: snap.y + iy * k,
      vx: (Math.random() - 0.5) * 380,
      vy: -Math.random() * 300,
      r: 3 + Math.random() * 9,
    }));

    const floor = snap.floorY + 6;
    const start = performance.now();
    let last = start;
    let raf = 0;
    const DURATION = 1900;
    const frame = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const age = now - start;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);
      const fade = Math.min(1, Math.max(0, (DURATION - age) / 500));

      for (const d of dust) {
        d.vy += 300 * dt;
        d.vx *= 0.96;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.r += 14 * dt;
        ctx.fillStyle = `rgba(200, 160, 120, ${0.18 * fade * Math.max(0, 1 - age / 1200)})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const s of shards) {
        if (!s.landed) {
          s.vy += 1700 * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.a += s.va * dt;
          if (s.y > floor && s.vy > 0) {
            s.y = floor;
            s.vy *= -0.28;
            s.vx *= 0.55;
            s.va *= 0.5;
            if (Math.abs(s.vy) < 60) s.landed = true;
          }
        } else {
          s.vx *= 0.9;
          s.x += s.vx * dt;
        }
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(s.x, s.y);
        ctx.rotate(s.a);
        ctx.scale(k, k);
        ctx.beginPath();
        s.poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(img, -s.cx, -s.cy);
        // A paler broken edge.
        ctx.lineWidth = 2 / k;
        ctx.strokeStyle = 'rgba(214, 160, 120, 0.7)';
        ctx.stroke();
        ctx.restore();
      }

      if (age < DURATION) raf = requestAnimationFrame(frame);
      else onDone();
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [snap, onDone]);

  return <canvas ref={ref} className="shatter" aria-hidden="true" />;
}
