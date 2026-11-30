/**
 * Runs the 10 fictional fixtures through a reading pipeline and scores them field by field.
 * Shared by the unit tests (mocked model) and the in-browser accuracy page (real on-device
 * model in Chrome).
 */
import { z } from 'zod';
import expectedFile from '../../../shared/fixtures/extraction/expected.json';
import { summarise, scoreDocument, type AccuracyReport } from './accuracy';
import type { ExtractionResult } from './extractDocument';
import type { FieldValue } from './fields';
import { POLICY_READER, QUOTE_READER } from './readers';

const texts = import.meta.glob<string>('../../../shared/fixtures/extraction/*.txt', {
  eager: true,
  query: '?raw',
  import: 'default',
});

const fieldValue = z.union([z.string(), z.number(), z.boolean(), z.null()]);
const expectedSchema = z.strictObject({
  description: z.string(),
  cases: z.array(
    z.strictObject({
      file: z.string(),
      kind: z.enum(['policy', 'quote']),
      expected: z.record(z.string(), fieldValue),
    }),
  ),
});

export interface ExtractionFixture {
  name: string;
  kind: 'policy' | 'quote';
  text: string;
  expected: Record<string, FieldValue>;
}

export function loadExtractionFixtures(): ExtractionFixture[] {
  return expectedSchema.parse(expectedFile).cases.map(({ file, kind, expected }) => {
    const text = Object.entries(texts).find(([path]) => path.endsWith(`/${file}`))?.[1];
    if (text === undefined) throw new Error(`Fixture text ${file} is missing.`);
    return { name: file, kind, text, expected };
  });
}

export function readerFor(kind: ExtractionFixture['kind']) {
  return kind === 'policy' ? POLICY_READER : QUOTE_READER;
}

export function valuesOf(result: ExtractionResult): Record<string, FieldValue> {
  return Object.fromEntries(result.fields.map((field) => [field.spec.key, field.value]));
}

export async function runAccuracy(
  fixtures: readonly ExtractionFixture[],
  read: (fixture: ExtractionFixture) => Promise<ExtractionResult>,
): Promise<AccuracyReport> {
  const documents = [];
  for (const fixture of fixtures) {
    const result = await read(fixture);
    documents.push(
      scoreDocument(
        fixture.name,
        readerFor(fixture.kind).fields,
        fixture.expected,
        valuesOf(result),
      ),
    );
  }
  return summarise(documents);
}
