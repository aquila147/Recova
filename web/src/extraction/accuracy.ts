/**
 * Field-level extraction accuracy against the fictional fixtures. A field is right when the
 * value matches, including null matching null; a value where the document says nothing counts
 * as wrong (a guess). Target: at least 90% across 5 policies and 5 quotes.
 */
import type { FieldSpec, FieldValue } from './fields';

export interface FieldScore {
  key: string;
  expected: FieldValue;
  actual: FieldValue;
  correct: boolean;
}

export interface DocumentScore {
  name: string;
  fields: FieldScore[];
  correct: number;
  total: number;
}

export interface AccuracyReport {
  documents: DocumentScore[];
  correct: number;
  total: number;
  accuracy: number;
}

function normaliseText(value: string): string {
  return value
    .toLowerCase()
    .replace(/\(fictional\)/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function valuesMatch(spec: FieldSpec, expected: FieldValue, actual: FieldValue): boolean {
  if (expected === null || actual === null) return expected === actual;
  switch (spec.kind) {
    case 'money':
      return (
        typeof actual === 'number' &&
        typeof expected === 'number' &&
        Math.abs(actual - expected) < 0.005
      );
    case 'rate':
      return (
        typeof actual === 'number' &&
        typeof expected === 'number' &&
        Math.abs(actual - expected) < 0.0005
      );
    case 'text': {
      // Names may come back slightly longer or shorter ("Example Private Hospital (fictional)").
      const want = normaliseText(String(expected));
      const got = normaliseText(String(actual));
      return got !== '' && (got === want || got.includes(want) || want.includes(got));
    }
    case 'tosp':
      return String(actual).toUpperCase() === String(expected).toUpperCase();
    case 'date':
    case 'enum':
    case 'boolean':
    case 'integer':
      return actual === expected;
  }
}

export function scoreDocument(
  name: string,
  specs: readonly FieldSpec[],
  expected: Readonly<Record<string, FieldValue>>,
  actual: Readonly<Record<string, FieldValue>>,
): DocumentScore {
  const fields = specs.map((spec) => {
    const want = expected[spec.key] ?? null;
    const got = actual[spec.key] ?? null;
    return { key: spec.key, expected: want, actual: got, correct: valuesMatch(spec, want, got) };
  });
  const correct = fields.filter((field) => field.correct).length;
  return { name, fields, correct, total: fields.length };
}

export function summarise(documents: readonly DocumentScore[]): AccuracyReport {
  const correct = documents.reduce((sum, doc) => sum + doc.correct, 0);
  const total = documents.reduce((sum, doc) => sum + doc.total, 0);
  return { documents: [...documents], correct, total, accuracy: total === 0 ? 0 : correct / total };
}
