import { useEffect, useMemo, useState } from 'react';
import { checkFees, type FeeCheck } from '../../benchmarks/feeCheck';
import type { WaterfallInput } from '../../calc/input';
import { formatDollars } from '../../calc/steps';
import type { WaterfallResult } from '../../calc/waterfall';
import { getBenchmarkRepository } from '../../data/benchmarks';
import type { BenchmarkSource } from '../../data/benchmarkRepository';
import { billFor } from '../../data/bills';
import { buildComparisons, type CompareCard } from '../../flow/compare';
import { privacyReceipt } from '../../privacy/session';

// Each result is listed once, even when React runs an effect twice (StrictMode, re-renders).
const recordedResults = new WeakSet<WaterfallResult>();
const recordedChecks = new Set<string>();

export interface FeeAnalysis {
  checks: FeeCheck[];
  source: BenchmarkSource;
}

/** Benchmarks and comparisons for a result; each run is listed in the privacy receipt. */
export function useResultAnalysis(
  input: WaterfallInput,
  result: WaterfallResult,
  tospCode: string,
) {
  const [fees, setFees] = useState<FeeAnalysis | null>(null);
  const bill = billFor(tospCode);
  const comparisons = useMemo<CompareCard[]>(
    () => buildComparisons(input, result, bill),
    [input, result, bill],
  );

  useEffect(() => {
    if (recordedResults.has(result)) return;
    recordedResults.add(result);
    privacyReceipt.recordOnDeviceStep({
      task: 'Calculate',
      label: 'Worked out who pays what',
      detail: `MediShield Life, plan, rider and MediSave applied to ${formatDollars(result.grossBill)} with the CPF and MOH rules. You pay ${formatDollars(result.segments.cash)} in cash.`,
      engine: 'exact-code',
    });
    privacyReceipt.recordOnDeviceStep({
      task: 'Compare',
      label: 'Compared panel and public hospital options',
      detail: 'Same calculation re-run with MOH median bills for public hospitals.',
      engine: 'exact-code',
    });
  }, [result]);

  useEffect(() => {
    let active = true;
    getBenchmarkRepository()
      .then(async (repository) => {
        const lookup = await repository.getProcedure(tospCode);
        if (!active) return;
        const checks = checkFees(input.admission, lookup.benchmark, repository.attendancePerDay());
        setFees({ checks, source: lookup.source });
        if (recordedChecks.has(tospCode)) return;
        recordedChecks.add(tospCode);
        privacyReceipt.recordOnDeviceStep({
          task: 'Benchmark check',
          label: 'Checked each fee against MOH benchmarks',
          detail:
            lookup.source === 'firestore'
              ? `${tospCode} ranges from Firestore (public MOH data), compared on this device.`
              : [
                  `${tospCode} ranges from the copy built into the app.`,
                  lookup.fallbackReason?.replace(/\.$/, '').concat('.'),
                ]
                  .filter((part) => part !== undefined)
                  .join(' '),
          engine: 'exact-code',
        });
      })
      .catch((error: unknown) => {
        console.warn('Benchmark check failed', error);
        if (active) setFees({ checks: [], source: 'bundled-sample' });
      });
    return () => {
      active = false;
    };
  }, [input, tospCode]);

  return { fees, comparisons, bill };
}
