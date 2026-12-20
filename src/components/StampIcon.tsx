import { useEffect, useRef } from 'react';
import type { StampShape } from '../glaze/decorations';
import { getStamp } from '../glaze/stamps';

/** A stamp drawn with the same code that presses it into the pot. */
export function StampIcon({ shape, colour, size = 34 }: { shape: StampShape; colour: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    c.width = Math.round(size * dpr);
    c.height = Math.round(size * dpr);
    const ctx = c.getContext('2d')!;
    ctx.setTransform((size * dpr) / 100, 0, 0, (size * dpr) / 100, 0, 0);
    ctx.clearRect(0, 0, 100, 100);
    ctx.fillStyle = colour;
    ctx.strokeStyle = colour;
    getStamp(shape).draw(ctx);
  }, [shape, colour, size]);
  return <canvas ref={ref} style={{ width: size, height: size }} aria-hidden="true" />;
}
