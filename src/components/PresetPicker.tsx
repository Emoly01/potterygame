import { useMemo } from 'react';
import { PRESETS, type PresetId } from '../pot/presets';
import { sampleProfile, type Profile } from '../pot/profile';

/** A small mirrored outline of a profile, for buttons. */
export function ProfileGlyph({ profile, size = 44 }: { profile: Profile; size?: number }) {
  const d = useMemo(() => {
    const s = sampleProfile(profile, 6);
    // Fit the tallest and widest presets in the same box so sizes compare honestly.
    const k = (size - 4) / 360;
    const cx = size / 2;
    const base = size - 2;
    const right = Array.from(s.ys, (y, i) => `${(cx + s.rs[i] * k).toFixed(1)},${(base - y * k).toFixed(1)}`);
    const left = Array.from(s.ys, (y, i) => `${(cx - s.rs[i] * k).toFixed(1)},${(base - y * k).toFixed(1)}`).reverse();
    return `M${right.join(' L')} L${left.join(' L')} Z`;
  }, [profile, size]);
  return (
    <svg className="profile-glyph" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export function PresetPicker({ current, onChoose }: { current: PresetId | null; onChoose(id: PresetId): void }) {
  return (
    <div className="preset-picker" role="group" aria-label="Start from a shape">
      {PRESETS.map((p) => (
        <button
          key={p.id}
          type="button"
          className={`preset ${p.id === current ? 'is-current' : ''}`}
          aria-pressed={p.id === current}
          onClick={() => onChoose(p.id)}
        >
          <ProfileGlyph profile={p.profile} />
          <span>{p.name}</span>
        </button>
      ))}
    </div>
  );
}
