/**
 * Compares each fee on the quote with MOH's fee benchmark for the procedure. MOH's ranges
 * exclude GST and quotes include it, so ranges are raised by the GST rate first. Exact code,
 * no AI; the result is a fact about the range, never advice.
 */
import type { WaterfallInput } from '../calc/input';
import { applyRate, dollarsToCents, type Cents } from '../calc/money';
import { rules } from '../calc/rules';
import { isDaySurgery } from '../calc/wards';
import type { FeeRange, ProcedureBenchmark } from '../data/schemas';

export type FeeLine = 'hospital' | 'surgeon' | 'anaesthetist' | 'attendance';
export type FeeVerdict = 'below' | 'within' | 'above';

export interface FeeCheck {
  line: FeeLine;
  label: string;
  quoted: Cents;
  /** GST-inclusive MOH range, or null when MOH publishes none for this fee. */
  range: { min: Cents; max: Cents } | null;
  verdict: FeeVerdict | null;
}

const LABELS: Record<FeeLine, string> = {
  hospital: 'Hospital charges',
  surgeon: 'Surgeon fee',
  anaesthetist: 'Anaesthetist fee',
  attendance: 'Doctor attendance fees',
};

function withGst(range: FeeRange, multiplier = 1): { min: Cents; max: Cents } {
  const factor = 1 + rules.gst.rate.value;
  return {
    min: applyRate(dollarsToCents(range.min * multiplier), factor),
    max: applyRate(dollarsToCents(range.max * multiplier), factor),
  };
}

export function verdictFor(quoted: Cents, range: { min: Cents; max: Cents }): FeeVerdict {
  if (quoted < range.min) return 'below';
  if (quoted > range.max) return 'above';
  return 'within';
}

export function checkFees(
  admission: WaterfallInput['admission'],
  benchmark: ProcedureBenchmark | null,
  attendancePerDay: FeeRange | null,
): FeeCheck[] {
  const careSetting = isDaySurgery(admission.wardType) ? 'day-surgery' : 'inpatient';
  const hospital =
    benchmark?.hospital.find((entry) => entry.careSetting === careSetting) ??
    benchmark?.hospital[0];
  const ranges: Record<FeeLine, { min: Cents; max: Cents } | null> = {
    hospital: hospital === undefined ? null : withGst(hospital.fee),
    surgeon: benchmark?.surgeon == null ? null : withGst(benchmark.surgeon),
    anaesthetist: benchmark?.anaesthetist == null ? null : withGst(benchmark.anaesthetist),
    // Attendance is benchmarked per day, so the range scales with the stay.
    attendance: attendancePerDay === null ? null : withGst(attendancePerDay, admission.days),
  };
  return (Object.keys(LABELS) as FeeLine[])
    .map((line) => {
      const quoted = dollarsToCents(admission.charges[line]);
      const range = ranges[line];
      return {
        line,
        label: LABELS[line],
        quoted,
        range,
        verdict: range === null ? null : verdictFor(quoted, range),
      };
    })
    .filter((check) => check.quoted > 0);
}
