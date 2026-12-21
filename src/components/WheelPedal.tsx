import type { CSSProperties } from 'react';
import { STOPPED, roughnessFor, speedWord } from '../pot/rings';

/**
 * The foot pedal: how fast the wheel turns. Slow leaves deep throwing rings in the
 * clay you shape, fast leaves it smooth, and a stopped wheel won't shape at all.
 */
export function WheelPedal({ speed, onChange }: { speed: number; onChange(speed: number): void }) {
  const word = speedWord(speed);
  const rough = roughnessFor(speed);
  const effect =
    speed < STOPPED ? 'clay won’t move' : rough > 0.55 ? 'deep rings' : rough > 0.15 ? 'gentle rings' : 'smooth walls';
  return (
    <div className="pedal">
      <label htmlFor="wheel-speed" className="pedal-label">
        <span className="pedal-title">Wheel</span>
        <span className="pedal-word">{word}</span>
      </label>
      <input
        id="wheel-speed"
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={speed}
        aria-valuetext={`${word}: ${effect}`}
        style={{ '--fill': `${speed * 100}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="pedal-effect">{effect}</span>
    </div>
  );
}
