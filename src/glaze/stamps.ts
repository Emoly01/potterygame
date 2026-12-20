import type { StampShape } from './decorations';
import type { StampMask } from './layers';

/**
 * Stamp shapes, each drawn into a 100×100 box. The same drawing makes the mask that
 * goes on the pot and the icon on the button.
 */
export interface StampDef {
  id: StampShape;
  name: string;
  draw(ctx: CanvasRenderingContext2D): void;
}

const circle = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};

const cutOut = (ctx: CanvasRenderingContext2D, draw: () => void) => {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  draw();
  ctx.restore();
};

export const STAMPS: readonly StampDef[] = [
  {
    id: 'moon',
    name: 'Moon',
    draw(ctx) {
      circle(ctx, 50, 50, 42);
      cutOut(ctx, () => circle(ctx, 68, 40, 36));
    },
  },
  {
    id: 'star',
    name: 'Star',
    draw(ctx) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? 47 : 20;
        ctx.lineTo(50 + r * Math.cos(a), 53 + r * Math.sin(a));
      }
      ctx.closePath();
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4;
      ctx.fill();
      ctx.stroke();
    },
  },
  {
    id: 'leaf',
    name: 'Leaf',
    draw(ctx) {
      ctx.beginPath();
      ctx.moveTo(50, 4);
      ctx.bezierCurveTo(84, 26, 86, 66, 50, 90);
      ctx.bezierCurveTo(14, 66, 16, 26, 50, 4);
      ctx.fill();
      ctx.fillRect(47, 86, 6, 12); // stalk
      cutOut(ctx, () => {
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(50, 20);
        ctx.lineTo(50, 80);
        for (const y of [36, 52, 66]) {
          ctx.moveTo(50, y + 8);
          ctx.lineTo(34, y - 4);
          ctx.moveTo(50, y + 8);
          ctx.lineTo(66, y - 4);
        }
        ctx.stroke();
      });
    },
  },
  {
    id: 'eye',
    name: 'Eye',
    draw(ctx) {
      const almond = () => {
        ctx.beginPath();
        ctx.moveTo(4, 50);
        ctx.quadraticCurveTo(50, 4, 96, 50);
        ctx.quadraticCurveTo(50, 96, 4, 50);
        ctx.closePath();
      };
      almond();
      ctx.fill();
      cutOut(ctx, () => {
        ctx.save();
        ctx.translate(50, 50);
        ctx.scale(0.8, 0.7);
        ctx.translate(-50, -50);
        almond();
        ctx.fill();
        ctx.restore();
      });
      circle(ctx, 50, 50, 17);
      cutOut(ctx, () => circle(ctx, 50, 50, 6));
    },
  },
  {
    id: 'spiral',
    name: 'Spiral',
    draw(ctx) {
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const turns = 2.6;
      for (let i = 0; i <= 160; i++) {
        const t = i / 160;
        const a = t * turns * 2 * Math.PI;
        const r = 4 + t * 40;
        ctx.lineTo(50 + r * Math.cos(a), 50 + r * Math.sin(a));
      }
      ctx.stroke();
    },
  },
  {
    id: 'crowFoot',
    name: 'Crow foot',
    draw(ctx) {
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      const hx = 50;
      const hy = 62;
      for (const [x, y] of [[18, 16], [50, 6], [82, 16], [50, 95]] as const) {
        ctx.moveTo(hx, hy);
        ctx.quadraticCurveTo((hx + x) / 2 + (x - hx) * 0.15, (hy + y) / 2, x, y);
      }
      ctx.stroke();
      circle(ctx, hx, hy, 9);
    },
  },
];

export function getStamp(id: StampShape): StampDef {
  const s = STAMPS.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown stamp ${id}`);
  return s;
}

const maskCache = new Map<string, StampMask>();

/** Rasterises a stamp to a w×h 0/1 mask (cached). */
export function stampMask(shape: StampShape, w: number, h: number): StampMask {
  const key = `${shape}:${w}x${h}`;
  const hit = maskCache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.scale(w / 100, h / 100);
  ctx.fillStyle = '#000';
  ctx.strokeStyle = '#000';
  getStamp(shape).draw(ctx);
  const px = ctx.getImageData(0, 0, w, h).data;
  const data = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) data[i] = px[i * 4 + 3] >= 128 ? 1 : 0;
  const mask = { w, h, data };
  if (maskCache.size > 200) maskCache.clear();
  maskCache.set(key, mask);
  return mask;
}
