import { useId, useState } from 'react';
import type { Residency } from './useEstimateFlow';

/** Two quick answers that change the maths: residency (pro-ration) and MediSave balance. */
export function ResultQuestions({
  residency,
  onResidency,
  medisaveBalance,
  onMedisaveBalance,
}: {
  residency: Residency;
  onResidency: (residency: Residency) => void;
  medisaveBalance: number | null;
  onMedisaveBalance: (balance: number | null) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState(medisaveBalance === null ? '' : String(medisaveBalance));
  const commit = () => {
    const amount = Number(draft.replace(/[,\s$]/g, ''));
    onMedisaveBalance(
      draft.trim() === '' || !Number.isFinite(amount) || amount < 0 ? null : amount,
    );
  };
  return (
    <div className="result-questions">
      <fieldset className="result-questions__group">
        <legend>You are a</legend>
        <div className="segmented">
          {(
            [
              ['citizen', 'Singapore Citizen'],
              ['permanent-resident', 'Permanent Resident'],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="segmented__option">
              <input
                type="radio"
                name={`${id}-residency`}
                checked={residency === value}
                onChange={() => {
                  onResidency(value);
                }}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="result-questions__group">
        <label htmlFor={`${id}-medisave`}>
          MediSave balance{' '}
          <span className="result-questions__hint">(optional; skip if unsure)</span>
        </label>
        <span className="result-questions__money">
          <span aria-hidden="true">S$</span>
          <input
            id={`${id}-medisave`}
            className="figure"
            inputMode="decimal"
            value={draft}
            placeholder="Limits only"
            onChange={(event) => {
              setDraft(event.target.value);
            }}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commit();
            }}
          />
        </span>
      </div>
    </div>
  );
}
