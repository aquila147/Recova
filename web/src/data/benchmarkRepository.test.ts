import { describe, expect, it } from 'vitest';
import sample from '../../../shared/data/sample/benchmarks.sample.json';
import { createBenchmarkRepository, selectLocalBenchmarks } from './benchmarkRepository';
import { billFileSchema } from './schemas';
import { createTospSearchIndex } from './tospSearch';

const billCodes = Object.values(
  import.meta.glob<unknown>('../../../data/raw/bills/*.json', { eager: true, import: 'default' }),
).map((bill) => billFileSchema.parse(bill).tospCode);

// What a fresh clone has: no generated data, only the committed sample.
const sampleOnly = selectLocalBenchmarks(undefined, sample);
const sf836a = sampleOnly.benchmarks.procedures.find((p) => p.tospCode === 'SF836A');

describe('benchmark data with only the committed sample present', () => {
  it('falls back to the sample', () => {
    expect(sampleOnly.source).toBe('bundled-sample');
  });

  it('includes every procedure that has bill data', () => {
    const codes = sampleOnly.benchmarks.procedures.map((p) => p.tospCode);
    expect(billCodes.length).toBeGreaterThan(0);
    expect(billCodes.filter((code) => !codes.includes(code))).toEqual([]);
  });

  it('still answers lookups and procedure search offline', async () => {
    const repository = createBenchmarkRepository({
      local: sampleOnly,
      readRemote: null,
      isSignedIn: () => false,
    });
    const lookup = await repository.getProcedure('SF836A');
    expect(lookup).toMatchObject({ source: 'bundled-sample', fallbackReason: null });
    expect(lookup.benchmark?.surgeon).toEqual({ min: 3000, max: 3800 });
    const search = createTospSearchIndex(repository.tospIndex());
    expect(search.search('knee scope', 3).map((r) => r.entry.code)).toContain('SB718K');
  });
});

describe('benchmark repository with Firestore', () => {
  it('reads from Firestore when signed in', async () => {
    const repository = createBenchmarkRepository({
      local: sampleOnly,
      readRemote: () => Promise.resolve({ ...sf836a, surgeon: { min: 3100, max: 3900 } }),
      isSignedIn: () => true,
    });
    const lookup = await repository.getProcedure('SF836A');
    expect(lookup.source).toBe('firestore');
    expect(lookup.benchmark?.surgeon).toEqual({ min: 3100, max: 3900 });
  });

  it('skips Firestore when not signed in', async () => {
    let calls = 0;
    const repository = createBenchmarkRepository({
      local: sampleOnly,
      readRemote: () => {
        calls += 1;
        return Promise.resolve(null);
      },
      isSignedIn: () => false,
    });
    expect((await repository.getProcedure('SF836A')).source).toBe('bundled-sample');
    expect(calls).toBe(0);
  });

  it('falls back to bundled data, with a reason, when Firestore fails', async () => {
    const repository = createBenchmarkRepository({
      local: sampleOnly,
      readRemote: () => Promise.reject(new Error('offline')),
      isSignedIn: () => true,
    });
    const lookup = await repository.getProcedure('SF836A');
    expect(lookup.source).toBe('bundled-sample');
    expect(lookup.fallbackReason).toBe('Firestore unavailable: offline');
    expect(lookup.benchmark).not.toBeNull();
  });

  it('rejects a malformed Firestore document', async () => {
    const repository = createBenchmarkRepository({
      local: sampleOnly,
      readRemote: () => Promise.resolve({ tospCode: 'SF836A', surgeon: 'cheap' }),
      isSignedIn: () => true,
    });
    const lookup = await repository.getProcedure('SF836A');
    expect(lookup.source).toBe('bundled-sample');
    expect(lookup.fallbackReason).toMatch(/failed validation/);
  });

  it('returns no benchmark for a code nobody has', async () => {
    const repository = createBenchmarkRepository({
      local: sampleOnly,
      readRemote: () => Promise.resolve(null),
      isSignedIn: () => true,
    });
    const lookup = await repository.getProcedure('SZ999Z');
    expect(lookup.benchmark).toBeNull();
    expect(lookup.fallbackReason).toBe('Firestore has no benchmark for SZ999Z.');
  });
});
