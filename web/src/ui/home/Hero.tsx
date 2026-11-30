import { DEMO_RESULT } from '../../flow/demoCase';
import { CashFigure, SegmentLedger, WaterfallBar } from '../statement/Statement';
import './home.css';

/** A worked example from the sample documents, so the payoff is visible before any upload. */
function ExampleStatement() {
  return (
    <aside className="example-statement" aria-labelledby="example-title">
      <header className="example-statement__header">
        <span className="example-statement__tag">Example</span>
        <h2 id="example-title" className="example-statement__title">
          ACL reconstruction, private hospital
        </h2>
        <p className="example-statement__meta">
          Shield plan with a rider, panel surgeon, pre-authorised
        </p>
      </header>
      <CashFigure result={DEMO_RESULT} size="hero" />
      <WaterfallBar result={DEMO_RESULT} labelled />
      <SegmentLedger result={DEMO_RESULT} hasShieldPlan />
      <p className="example-statement__footnote">
        From the fictional sample documents, worked through by the same calculator you will use.
      </p>
    </aside>
  );
}

export function Hero({ onStart }: { onStart: () => void }) {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero__copy">
        <h1 id="hero-title">Know what you'll pay before surgery</h1>
        <p>
          Recova reads your insurance policy and your hospital quote on this device. Then it works
          through MediShield Life, your Shield plan, your rider and MediSave to the cash left for
          you to pay.
        </p>
        <button type="button" className="button button--primary" onClick={onStart}>
          Start with your policy
        </button>
        <p className="hero__fineprint">Estimate only; not financial or medical advice.</p>
      </div>
      <ExampleStatement />
    </section>
  );
}
