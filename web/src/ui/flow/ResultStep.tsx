import { ChevronRight } from 'lucide-react';
import { CALCULATION_ASSUMPTIONS } from '../../calc/assumptions';
import { formatDollars } from '../../calc/steps';
import { MohDataNotice } from '../legal/MohDataNotice';
import { CashFigure, SegmentLedger, WaterfallBar } from '../statement/Statement';
import type { Estimate } from './useEstimateFlow';

export function ResultStep({ estimate, onFix }: { estimate: Estimate | null; onFix: () => void }) {
  if (estimate === null || estimate.status === 'incomplete') {
    return (
      <div className="result-step__incomplete" role="status">
        <p>A few things are needed before we can work out what you pay:</p>
        <ul>
          {(estimate?.missing ?? ['Your quote']).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <button type="button" className="button button--primary" onClick={onFix}>
          Go back to your quote
        </button>
      </div>
    );
  }
  const { result, notes } = estimate;
  return (
    <div className="result-step">
      <CashFigure result={result} size="hero" />
      <WaterfallBar result={result} />
      <SegmentLedger result={result} />

      {notes.length > 0 && (
        <div className="result-step__notes">
          <h3>Filled in for you</h3>
          <ul>
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      <details className="how-we-calculated">
        <summary>
          <ChevronRight
            className="how-we-calculated__chevron"
            aria-hidden="true"
            size={18}
            strokeWidth={1.75}
          />
          How we calculated this
        </summary>
        <ol className="how-we-calculated__steps">
          {result.steps.map((step) => (
            <li key={step.id}>
              <span className="how-we-calculated__label">{step.label}</span>
              <span className="how-we-calculated__amount figure">{formatDollars(step.amount)}</span>
              <span className="how-we-calculated__working">{step.working}</span>
            </li>
          ))}
        </ol>
        <h3>How we read the rules</h3>
        <ul>
          {CALCULATION_ASSUMPTIONS.map((assumption) => (
            <li key={assumption}>{assumption}</li>
          ))}
        </ul>
        <p className="how-we-calculated__sources">
          Rates and limits come from CPF and MOH; each figure links to its source in the rules file.
        </p>
        <MohDataNotice />
      </details>
    </div>
  );
}
