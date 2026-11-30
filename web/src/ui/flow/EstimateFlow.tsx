import { useEffect, useRef, type Ref } from 'react';
import { SAMPLE_DOCUMENTS } from '../../flow/demoCase';
import { AskPanel } from '../ask/AskPanel';
import { DocumentReaderPanel } from '../extraction/DocumentReaderPanel';
import { ProcedureMatch } from './ProcedureMatch';
import { ResultQuestions } from './ResultQuestions';
import { ResultStep } from './ResultStep';
import { StepRail } from './StepRail';
import { STEP_TITLES } from './stepTitles';
import { useEstimateFlow, type Step } from './useEstimateFlow';
import './flow.css';

const STEP_INTRO: Record<Step, string> = {
  1: 'Add your Integrated Shield Plan policy schedule. Your name, NRIC and policy number are hidden on this device before anything reads it.',
  2: "Add the hospital's estimate. It is read on this device; only the procedure may later be matched in the cloud.",
  3: 'Insurance first, then your rider, then MediSave. What is left is your cash.',
};

/** The guided estimate: one step in focus, with a rail showing where you are. */
export function EstimateFlow({ ref }: { ref: Ref<HTMLElement> }) {
  const flow = useEstimateFlow();
  const { step, setStep, coverage, setCoverage, policy, quote, index, estimate } = flow;
  const heading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    // Move focus to the new step's heading so keyboard and screen-reader users follow along.
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    heading.current?.focus();
  }, [step]);

  const quoteValues = quote.state.status === 'done' ? quote.state.values : null;
  const canContinue = step === 1 ? flow.reachable(2) : flow.reachable(3);

  return (
    <section ref={ref} className="estimate-flow" aria-labelledby="step-heading">
      <StepRail current={step} reachable={flow.reachable} onSelect={setStep} />
      <div className={`estimate-flow__panel${step === 3 ? ' estimate-flow__panel--wide' : ''}`}>
        <p className="section-number">Step {step} of 3</p>
        <h2 id="step-heading" ref={heading} tabIndex={-1}>
          {STEP_TITLES[step]}
        </h2>
        <p className="estimate-flow__intro">{STEP_INTRO[step]}</p>

        {step === 1 && (
          <>
            <fieldset className="coverage-choice">
              <legend className="visually-hidden">Your insurance</legend>
              <label>
                <input
                  type="radio"
                  name="coverage"
                  checked={coverage === 'integrated-shield-plan'}
                  onChange={() => {
                    setCoverage('integrated-shield-plan');
                  }}
                />
                I have an Integrated Shield Plan
              </label>
              <label>
                <input
                  type="radio"
                  name="coverage"
                  checked={coverage === 'medishield-life-only'}
                  onChange={() => {
                    setCoverage('medishield-life-only');
                  }}
                />
                No Shield plan: MediShield Life only
              </label>
            </fieldset>
            {coverage === 'integrated-shield-plan' && (
              <DocumentReaderPanel
                reader={policy}
                sampleText={SAMPLE_DOCUMENTS.policy}
                sampleLabel="Try the sample ACL documents"
              />
            )}
          </>
        )}

        {step === 2 && (
          <>
            <DocumentReaderPanel
              reader={quote}
              sampleText={SAMPLE_DOCUMENTS.quote}
              sampleLabel="Try the sample ACL quote"
            />
            {quoteValues !== null && (
              <ProcedureMatch
                index={index}
                procedure={quoteValues.procedure ?? null}
                tospCode={quoteValues.tospCode ?? null}
                onChoose={(code) => {
                  quote.updateField('tospCode', code);
                }}
              />
            )}
          </>
        )}

        {step === 3 && (
          <>
            <ResultStep
              estimate={estimate}
              ask={
                estimate?.status === 'ready' ? (
                  <AskPanel
                    input={estimate.input}
                    result={estimate.result}
                    tospCode={estimate.tospCode}
                  />
                ) : null
              }
              questions={
                <ResultQuestions
                  residency={flow.residency}
                  onResidency={flow.setResidency}
                  medisaveBalance={flow.medisaveBalance}
                  onMedisaveBalance={flow.setMedisaveBalance}
                />
              }
              onFix={() => {
                setStep(2);
              }}
            />
            <div className="estimate-flow__actions">
              <button
                type="button"
                className="button button--quiet"
                onClick={() => {
                  setStep(2);
                }}
              >
                Back to your quote
              </button>
            </div>
          </>
        )}

        {step < 3 && (
          <div className="estimate-flow__actions">
            {step > 1 && (
              <button
                type="button"
                className="button button--quiet"
                onClick={() => {
                  setStep(1);
                }}
              >
                Back to your coverage
              </button>
            )}
            <button
              type="button"
              className="button button--primary"
              disabled={!canContinue}
              onClick={() => {
                setStep(step === 1 ? 2 : 3);
              }}
            >
              {step === 1 ? 'Continue to your quote' : "See what you'll pay"}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
