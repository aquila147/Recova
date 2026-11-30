import { describe, expect, it } from 'vitest';
import sample from '../../../shared/data/sample/benchmarks.sample.json';
import { checkFees, verdictFor } from '../benchmarks/feeCheck';
import { dollarsToCents } from '../calc/money';
import { calculateWaterfall } from '../calc/waterfall';
import { billFor } from '../data/bills';
import { benchmarksFileSchema } from '../data/schemas';
import { loadExtractionFixtures } from '../extraction/fixtureRun';
import { buildComparisons } from './compare';
import { sampleTableFor } from './demoCase';
import { toWaterfallInput } from './toWaterfallInput';

const fixtures = loadExtractionFixtures();
const policy = fixtures.find((f) => f.name === 'policy-1.txt')?.expected ?? {};
const quote = fixtures.find((f) => f.name === 'quote-1.txt')?.expected ?? {};
const mapped = toWaterfallInput({
  coverage: { kind: 'integrated-shield-plan', policy },
  quote,
  tableFor: sampleTableFor,
});
if (!mapped.ok) throw new Error('The sample ACL case is incomplete.');
const input = mapped.input;
const yours = calculateWaterfall(input);
const benchmarks = benchmarksFileSchema.parse(sample);
const sb701k = benchmarks.procedures.find((p) => p.tospCode === 'SB701K') ?? null;
const attendance = benchmarks.inpatientAttendance[0]?.officeHoursPerDay ?? null;

describe('fee checks against MOH benchmarks (GST included)', () => {
  it('finds every fee on the sample ACL quote within range', () => {
    const checks = checkFees(input.admission, sb701k, attendance);
    expect(checks.map((check) => [check.line, check.verdict])).toEqual([
      ['hospital', 'within'],
      ['surgeon', 'within'],
      ['anaesthetist', 'within'],
      ['attendance', 'within'],
    ]);
    // Surgeon S$8,400–S$12,000 before GST is S$9,156–S$13,080 with 9% GST, as MOH prints it.
    expect(checks[1]?.range).toEqual({ min: dollarsToCents(9156), max: dollarsToCents(13080) });
  });

  it('flags a fee above the range', () => {
    const charges = { ...input.admission.charges, surgeon: 14000 };
    const checks = checkFees({ ...input.admission, charges }, sb701k, attendance);
    expect(checks.find((check) => check.line === 'surgeon')?.verdict).toBe('above');
  });

  it('says below, within or above at the edges', () => {
    const range = { min: 100, max: 200 };
    expect([99, 100, 200, 201].map((amount) => verdictFor(amount, range))).toEqual([
      'below',
      'within',
      'within',
      'above',
    ]);
  });

  it('reports no verdict when MOH publishes no range', () => {
    expect(checkFees(input.admission, null, null).every((check) => check.verdict === null)).toBe(
      true,
    );
  });
});

describe('compare cards for the sample ACL case', () => {
  const cards = buildComparisons(input, yours, billFor('SB701K'));

  it('shows no change for panel and pre-authorisation, which the quote already has', () => {
    expect(cards[0]).toMatchObject({ id: 'panel', difference: 0 });
  });

  it('prices the public options from the MOH median bills', () => {
    // B2 subsidised, median S$5,996: your share S$3,624.80 is all within MediSave limits.
    expect(cards[1]).toMatchObject({
      id: 'public-subsidised',
      bill: dollarsToCents(5996),
      cash: 0,
      difference: -dollarsToCents(851),
    });
    // Class A unsubsidised, median S$18,830: S$4,266.50 share, S$3,900 MediSave, S$366.50 cash.
    expect(cards[2]).toMatchObject({
      id: 'public-unsubsidised',
      bill: dollarsToCents(18830),
      cash: dollarsToCents(366.5),
    });
  });

  it('says so when MOH has no bill data', () => {
    expect(
      buildComparisons(input, yours, null)
        .slice(1)
        .every((card) => card.cash === null),
    ).toBe(true);
  });
});
