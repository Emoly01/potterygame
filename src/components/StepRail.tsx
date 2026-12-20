import type { Step } from '../state/potReducer';

const STEPS: { id: Step; label: string; milestone: string }[] = [
  { id: 'throw', label: 'Throw', milestone: 'M1' },
  { id: 'glaze', label: 'Glaze', milestone: 'M2' },
  { id: 'fire', label: 'Fire', milestone: 'M3' },
  { id: 'reveal', label: 'Reveal', milestone: 'M3' },
  { id: 'shelf', label: 'Shelf', milestone: 'M4' },
];

/** Throw → Glaze → Fire → Reveal → Shelf. Built steps can be clicked; the rest are locked. */
export function StepRail({ current, available, onGo }: { current: Step; available: Step[]; onGo(step: Step): void }) {
  return (
    <nav className="step-rail" aria-label="Steps">
      <ol>
        {STEPS.map((s, i) => {
          const open = available.includes(s.id);
          const cls = s.id === current ? 'is-current' : open ? '' : 'is-locked';
          return (
            <li key={s.id} className={cls}>
              <button
                type="button"
                disabled={!open}
                aria-current={s.id === current ? 'step' : undefined}
                title={open ? s.label : `${s.label}: not built yet (${s.milestone})`}
                onClick={() => onGo(s.id)}
              >
                <span className="step-num">{i + 1}</span>
                <span className="step-label">{s.label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
