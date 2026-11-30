import { useEffect, useMemo, useState } from 'react';
import type { WaterfallInput } from '../../calc/input';
import type { TospTable } from '../../calc/tospTables';
import { calculateWaterfall, type WaterfallResult } from '../../calc/waterfall';
import { getBenchmarkRepository } from '../../data/benchmarks';
import type { TospIndexEntry } from '../../data/schemas';
import type { FieldValue } from '../../extraction/fields';
import { sampleTableFor } from '../../flow/demoCase';
import { toWaterfallInput } from '../../flow/toWaterfallInput';
import { useDocumentReader } from '../extraction/useDocumentReader';

export type Step = 1 | 2 | 3;
export type CoverageChoice = 'integrated-shield-plan' | 'medishield-life-only';
export type Residency = WaterfallInput['residency'];

export type Estimate =
  | {
      status: 'ready';
      input: WaterfallInput;
      result: WaterfallResult;
      tospCode: string;
      notes: string[];
    }
  | { status: 'incomplete'; missing: string[] };

function valuesOf(reader: ReturnType<typeof useDocumentReader>): Record<string, FieldValue> | null {
  return reader.state.status === 'done' ? reader.state.values : null;
}

/** The three-step flow: coverage, quote, result. One step is in focus at a time. */
export function useEstimateFlow() {
  const [step, setStep] = useState<Step>(1);
  const [coverage, setCoverage] = useState<CoverageChoice>('integrated-shield-plan');
  const [residency, setResidency] = useState<Residency>('citizen');
  const [medisaveBalance, setMedisaveBalance] = useState<number | null>(null);
  const [index, setIndex] = useState<TospIndexEntry[]>([]);
  const policy = useDocumentReader('policy');
  const quote = useDocumentReader('quote');

  useEffect(() => {
    let active = true;
    getBenchmarkRepository().then(
      (repository) => {
        if (active) setIndex(repository.tospIndex());
      },
      (error: unknown) => {
        console.warn('Bundled benchmarks could not load; using the demo sample only', error);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const policyValues = valuesOf(policy);
  const quoteValues = valuesOf(quote);
  const coverageReady = coverage === 'medishield-life-only' || policyValues !== null;

  const estimate = useMemo<Estimate | null>(() => {
    if (quoteValues === null || !coverageReady) return null;
    const tableFor = (code: string): TospTable | null =>
      index.find((entry) => entry.code === code)?.table ?? sampleTableFor(code);
    const mapped = toWaterfallInput({
      coverage:
        coverage === 'integrated-shield-plan' && policyValues !== null
          ? { kind: 'integrated-shield-plan', policy: policyValues }
          : { kind: 'medishield-life-only' },
      quote: quoteValues,
      tableFor,
      residency,
      medisaveBalance,
    });
    if (!mapped.ok) return { status: 'incomplete', missing: mapped.missing };
    const result = calculateWaterfall(mapped.input);
    return {
      status: 'ready',
      input: mapped.input,
      result,
      tospCode: typeof quoteValues.tospCode === 'string' ? quoteValues.tospCode : '',
      notes: [...mapped.notes, ...result.assumptions],
    };
  }, [coverage, coverageReady, policyValues, quoteValues, index, residency, medisaveBalance]);

  const reachable = (target: Step) =>
    target === 1 ||
    (target === 2 && coverageReady) ||
    (target === 3 && coverageReady && quoteValues !== null);

  return {
    step,
    setStep,
    reachable,
    coverage,
    setCoverage,
    residency,
    setResidency,
    medisaveBalance,
    setMedisaveBalance,
    policy,
    quote,
    index,
    estimate,
  };
}
