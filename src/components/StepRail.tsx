import type { Step } from '../state/potReducer';

const STEPS: { id: Step; label: string }[] = [
  { id: 'throw', label: 'Throw' },
  { id: 'glaze', label: 'Glaze' },
  { id: 'fire', label: 'Fire' },
  { id: 'reveal', label: 'Reveal' },
  { id: 'shelf', label: 'Shelf' },
];

/** Why a step can't be reached from here (the rail shows it on hover). */
function lockedReason(step: Step, current: Step): string {
  if (current === 'fire') return 'The kiln is firing';
  if (current === 'reveal') return 'Shelve or smash this pot first';
  if (step === 'fire') return 'Fire it from the Glaze step';
  return 'Comes after the kiln';
}

/** Throw → Glaze → Fire → Reveal → Shelf. Reachable steps can be clicked. */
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
                aria-label={s.label}
                aria-current={s.id === current ? 'step' : undefined}
                title={open ? s.label : `${s.label}: ${lockedReason(s.id, current)}`}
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
