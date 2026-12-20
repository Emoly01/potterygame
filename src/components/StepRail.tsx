import type { Step } from '../state/potReducer';

const STEPS: { id: Step; label: string; milestone: string }[] = [
  { id: 'throw', label: 'Throw', milestone: 'M1' },
  { id: 'glaze', label: 'Glaze', milestone: 'M2' },
  { id: 'fire', label: 'Fire', milestone: 'M3' },
  { id: 'reveal', label: 'Reveal', milestone: 'M3' },
  { id: 'shelf', label: 'Shelf', milestone: 'M4' },
];

/** Throw → Glaze → Fire → Reveal → Shelf. Steps that aren't built yet are shown but locked. */
export function StepRail({ current, available }: { current: Step; available: Step[] }) {
  return (
    <nav className="step-rail" aria-label="Steps">
      <ol>
        {STEPS.map((s, i) => {
          const open = available.includes(s.id);
          return (
            <li
              key={s.id}
              className={s.id === current ? 'is-current' : open ? '' : 'is-locked'}
              aria-current={s.id === current ? 'step' : undefined}
              title={open ? s.label : `${s.label}: not built yet (${s.milestone})`}
            >
              <span className="step-num">{i + 1}</span>
              <span className="step-label">{s.label}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
