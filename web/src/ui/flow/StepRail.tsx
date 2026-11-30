import { Check } from 'lucide-react';
import { STEP_TITLES } from './stepTitles';
import type { Step } from './useEstimateFlow';

/** The three steps in order; the current one in teal, done ones ticked and revisitable. */
export function StepRail({
  current,
  reachable,
  onSelect,
}: {
  current: Step;
  reachable: (step: Step) => boolean;
  onSelect: (step: Step) => void;
}) {
  const steps: Step[] = [1, 2, 3];
  return (
    <nav aria-label="Steps">
      <ol className="step-rail">
        {steps.map((step) => {
          const state = step === current ? 'current' : step < current ? 'done' : 'todo';
          return (
            <li key={step} className={`step-rail__item step-rail__item--${state}`}>
              <button
                type="button"
                className="step-rail__button"
                aria-current={state === 'current' ? 'step' : undefined}
                disabled={!reachable(step) || state === 'current'}
                onClick={() => {
                  onSelect(step);
                }}
              >
                <span className="step-rail__number figure" aria-hidden="true">
                  {state === 'done' ? <Check size={14} strokeWidth={2} /> : step}
                </span>
                <span className="step-rail__title">
                  <span className="visually-hidden">Step {step}: </span>
                  {STEP_TITLES[step]}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
