import { describe, expect, it } from 'vitest';
import type { HybridAnswer } from '../ai/hybridModel';
import { regexScrub } from '../privacy/regexScrub';
import { extractDocument, type ExtractionModel } from './extractDocument';
import { loadExtractionFixtures, readerFor, runAccuracy, valuesOf } from './fixtureRun';
import { readDocument } from './readDocument';
import { POLICY_READER, QUOTE_READER } from './readers';

const ON_DEVICE = { location: 'on-device', modelName: 'Gemini Nano (Chrome built-in)' } as const;
const fixtures = loadExtractionFixtures();

/** A model that replies with the given objects in turn (the last one repeats). */
function mockModel(
  replies: readonly unknown[],
  options: { images?: boolean } = {},
): ExtractionModel & { prompts: string[] } {
  const prompts: string[] = [];
  let call = 0;
  const reply = (prompt: string): Promise<HybridAnswer> => {
    prompts.push(prompt);
    const next = replies[Math.min(call, replies.length - 1)];
    call += 1;
    return Promise.resolve({
      text: typeof next === 'string' ? next : JSON.stringify(next),
      inference: ON_DEVICE,
    });
  };
  return {
    prompts,
    generate: reply,
    generateWithImage: options.images === true ? (prompt) => reply(prompt) : null,
  };
}

const scrubbed = (text: string) => regexScrub(text).text;

describe('extraction accuracy over the 10 fictional fixtures', () => {
  it('has 5 policies and 5 quotes, and the demo pair is an ACL reconstruction with a rider', () => {
    expect(fixtures.filter((f) => f.kind === 'policy')).toHaveLength(5);
    expect(fixtures.filter((f) => f.kind === 'quote')).toHaveLength(5);
    const demoQuote = fixtures.find((f) => f.name === 'quote-1.txt');
    const demoPolicy = fixtures.find((f) => f.name === 'policy-1.txt');
    expect(demoQuote?.expected).toMatchObject({ tospCode: 'SB701K', wardType: 'private' });
    expect(demoPolicy?.expected).toMatchObject({ wardEntitlement: 'private', hasRider: true });
  });

  it('keeps a correct model answer intact through scrubbing, validation and grounding (100%)', async () => {
    const report = await runAccuracy(fixtures, (fixture) =>
      extractDocument(
        readerFor(fixture.kind),
        { kind: 'text', text: scrubbed(fixture.text) },
        mockModel([fixture.expected]),
      ),
    );
    expect(report.documents.filter((doc) => doc.correct < doc.total)).toEqual([]);
    expect(report.accuracy).toBe(1);
  });

  it('meets the 90% target when the model misses some fields, with patterns filling labelled gaps', async () => {
    // Simulates a weak model: it drops every money field and the rider date.
    const report = await runAccuracy(fixtures, (fixture) => {
      const weak = Object.fromEntries(
        Object.entries(fixture.expected).map(([key, value]) => [
          key,
          typeof value === 'number' && value > 1 ? null : key === 'riderStartDate' ? null : value,
        ]),
      );
      return extractDocument(
        readerFor(fixture.kind),
        { kind: 'text', text: scrubbed(fixture.text) },
        mockModel([weak]),
      );
    });
    expect(report.accuracy).toBeGreaterThanOrEqual(0.9);
  });

  it('reports the pattern-only baseline used for manual entry', async () => {
    const report = await runAccuracy(fixtures, (fixture) =>
      extractDocument(
        readerFor(fixture.kind),
        { kind: 'text', text: scrubbed(fixture.text) },
        null,
      ),
    );
    // Labelled lines only; the prose letter (policy-4) is the main gap the model must close.
    expect(report.accuracy).toBeGreaterThanOrEqual(0.75);
  });
});

describe('extractDocument', () => {
  const quote = fixtures.find((f) => f.name === 'quote-1.txt');
  const text = scrubbed(quote?.text ?? '');

  it('drops numbers the model invented and marks them', async () => {
    const result = await extractDocument(
      QUOTE_READER,
      { kind: 'text', text },
      mockModel([{ ...quote?.expected, surgeonFee: 12000, attendanceFee: 999 }]),
    );
    const byKey = Object.fromEntries(result.fields.map((field) => [field.spec.key, field]));
    // 12,000 is not in the quote; the labelled $9,800 line wins.
    expect(byKey.surgeonFee).toMatchObject({ value: 9800, source: 'pattern', status: 'found' });
    expect(byKey.attendanceFee).toMatchObject({ value: 420, source: 'pattern' });
  });

  it('marks a dropped guess when no labelled line can replace it', async () => {
    const result = await extractDocument(
      POLICY_READER,
      { kind: 'text', text: 'Plan: Basic Shield\nWard entitlement: Private hospital' },
      mockModel([{ deductible: 3500, planName: 'Basic Shield' }]),
    );
    const deductible = result.fields.find((field) => field.spec.key === 'deductible');
    expect(deductible).toMatchObject({ value: null, status: 'not-in-document' });
  });

  it('accepts amounts written as text and rates written as percentages', async () => {
    const result = await extractDocument(
      POLICY_READER,
      { kind: 'text', text: 'Deductible: $3,500\nCo-insurance: 10%' },
      mockModel([{ deductible: '$3,500', coInsuranceRate: '10%' }]),
    );
    expect(valuesOf(result)).toMatchObject({ deductible: 3500, coInsuranceRate: 0.1 });
  });

  it('retries once on broken JSON, then falls back to the pre-filled form with a reason', async () => {
    const model = mockModel(['not json', 'still not json']);
    const result = await extractDocument(QUOTE_READER, { kind: 'text', text }, model);
    expect(model.prompts).toHaveLength(2);
    expect(result.mode).toBe('manual');
    if (result.mode === 'manual') expect(result.reason).toMatch(/no usable answer/);
    expect(valuesOf(result)).toMatchObject({ surgeonFee: 9800, tospCode: 'SB701K' });
  });

  it('shows the pre-filled manual form, with the reason, when there is no on-device model', async () => {
    const result = await extractDocument(QUOTE_READER, { kind: 'text', text }, null);
    expect(result.mode).toBe('manual');
    if (result.mode === 'manual') expect(result.reason).toMatch(/no on-device model/);
    expect(valuesOf(result)).toMatchObject({ hospitalCharges: 16200, totalEstimate: 28520 });
  });

  it('splits a long document by section and keeps every prompt under the limit', async () => {
    const filler = Array.from(
      { length: 120 },
      (_, index) => `Clause ${String(index)}: ${'terms and conditions '.repeat(4)}`,
    ).join('\n');
    const long = `${filler}\n\nPLAN DETAILS\nDeductible: $3,500\n\n${filler}`;
    const model = mockModel([{ deductible: null }, { deductible: 3500 }, { deductible: null }]);
    const result = await extractDocument(POLICY_READER, { kind: 'text', text: long }, model);
    expect(model.prompts.length).toBeGreaterThan(1);
    expect(model.prompts.every((prompt) => prompt.length < 9000)).toBe(true);
    expect(valuesOf(result).deductible).toBe(3500);
  });

  it('asks for paste or typing when photos are not supported on this device', async () => {
    const result = await extractDocument(
      QUOTE_READER,
      { kind: 'image', image: { mimeType: 'image/jpeg', base64: '' } },
      mockModel([{}]),
    );
    expect(result.mode).toBe('manual');
    if (result.mode === 'manual') expect(result.reason).toMatch(/cannot read photos/);
  });

  it('reads a photo on the device when supported, leaving values for the user to confirm', async () => {
    const result = await extractDocument(
      QUOTE_READER,
      { kind: 'image', image: { mimeType: 'image/png', base64: '' } },
      mockModel([quote?.expected], { images: true }),
    );
    expect(result.mode).toBe('on-device');
    expect(valuesOf(result).surgeonFee).toBe(9800);
  });
});

describe('prefill', () => {
  it('reads the hospital name from a labelled line, not the label', async () => {
    const result = await extractDocument(
      QUOTE_READER,
      { kind: 'text', text: 'Hospital: Example Private Hospital\nSurgeon fee: $9,800' },
      null,
    );
    expect(valuesOf(result).hospitalName).toBe('Example Private Hospital');
  });
});

describe('readDocument', () => {
  it('scrubs personal data before the model sees the text', async () => {
    const quote = fixtures.find((f) => f.name === 'quote-1.txt');
    const model = mockModel([quote?.expected]);
    const reading = await readDocument(
      QUOTE_READER,
      { kind: 'text', text: quote?.text ?? '' },
      {
        model,
        scrub: (raw) =>
          Promise.resolve({ status: 'regex-only', reason: 'test', ...regexScrub(raw) }),
      },
    );
    expect(model.prompts.join('\n')).not.toContain('S9912345A');
    expect(model.prompts.join('\n')).not.toContain('Testa Fakename');
    expect(reading.extraction.mode).toBe('on-device');
  });
});
