import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { BenchmarkStrips } from './BenchmarkStrips';
import { CompareCards } from './CompareCards';
import { useResultAnalysis } from './useResultAnalysis';
import { CALCULATION_ASSUMPTIONS } from '../../calc/assumptions';
import { formatDollars } from '../../calc/steps';
import { MohDataNotice } from '../legal/MohDataNotice';
import { CashFigure, SegmentLedger, WaterfallBar } from '../statement/Statement';
import type { Estimate } from './useEstimateFlow';

/** Benchmarks and comparisons need hooks, so they live in their own component. */
function ResultAnalysis({ estimate }: { estimate: Extract<Estimate, { status: 'ready' }> }) {
  const { fees, comparisons, bill } = useResultAnalysis(
    estimate.input,
    estimate.result,
    estimate.tospCode,
  );
  return (
    <aside className="result-step__aside" aria-label="Your options and MOH benchmarks">
      <CompareCards cards={comparisons} />
      <BenchmarkStrips fees={fees} bill={bill} />
    </aside>
  );
}

export function ResultStep({
  estimate,
  questions,
  ask,
  onFix,
}: {
  estimate: Estimate | null;
  /** Residency and MediSave balance; asked here because they change the result. */
  questions: ReactNode;
  /** "Ask about your estimate" (cloud, anonymous). */
  ask: ReactNode;
  onFix: () => void;
}) {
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
      <div className="result-step__main">
        {questions}
        <CashFigure result={result} size="hero" />
        <WaterfallBar result={result} labelled />
        <SegmentLedger
          result={result}
          hasShieldPlan={estimate.input.coverage.kind === 'integrated-shield-plan'}
        />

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
                <span className="how-we-calculated__amount figure">
                  {formatDollars(step.amount)}
                </span>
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
            Rates and limits come from CPF and MOH; each figure links to its source in the rules
            file.
          </p>
          <MohDataNotice />
        </details>
        {ask}
      </div>
      <ResultAnalysis estimate={estimate} />
    </div>
  );
}
