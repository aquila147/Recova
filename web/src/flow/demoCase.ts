/**
 * The worked example on the welcome screen: the fictional sample ACL documents (policy-1 and
 * quote-1), read with their expected fields and run through the real calculator. Nothing here
 * is hand-typed, so the example always matches what the app would really show.
 */
import samplePolicyText from '../../../shared/fixtures/extraction/policy-1.txt?raw';
import sampleQuoteText from '../../../shared/fixtures/extraction/quote-1.txt?raw';
import sample from '../../../shared/data/sample/benchmarks.sample.json';
import { calculateWaterfall, type WaterfallResult } from '../calc/waterfall';
import type { TospTable } from '../calc/tospTables';
import { benchmarksFileSchema } from '../data/schemas';
import { loadExtractionFixtures } from '../extraction/fixtureRun';
import { toWaterfallInput } from './toWaterfallInput';

const sampleBenchmarks = benchmarksFileSchema.parse(sample);

export function sampleTableFor(tospCode: string): TospTable | null {
  return (
    sampleBenchmarks.procedures.find((procedure) => procedure.tospCode === tospCode)?.table ?? null
  );
}

export const SAMPLE_DOCUMENTS = { policy: samplePolicyText, quote: sampleQuoteText } as const;

function demoResult(): WaterfallResult {
  const fixtures = loadExtractionFixtures();
  const policy = fixtures.find((fixture) => fixture.name === 'policy-1.txt');
  const quote = fixtures.find((fixture) => fixture.name === 'quote-1.txt');
  if (policy === undefined || quote === undefined)
    throw new Error('Sample ACL fixtures are missing.');
  const mapped = toWaterfallInput({
    coverage: { kind: 'integrated-shield-plan', policy: policy.expected },
    quote: quote.expected,
    tableFor: sampleTableFor,
  });
  if (!mapped.ok) throw new Error(`Sample ACL case is incomplete: ${mapped.missing.join(', ')}`);
  return calculateWaterfall(mapped.input);
}

/** ACL reconstruction at a private hospital, private IP with a new-design rider, panel doctor. */
export const DEMO_RESULT = demoResult();
