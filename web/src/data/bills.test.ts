import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import sample from '../../../shared/data/sample/benchmarks.sample.json';
import { benchmarksFileSchema, billFileSchema } from './schemas';

const billsDir = join(import.meta.dirname, '..', '..', '..', 'data', 'raw', 'bills');
const bills = readdirSync(billsDir)
  .filter((name) => name.endsWith('.json'))
  .map((name) => ({
    name,
    bill: billFileSchema.parse(JSON.parse(readFileSync(join(billsDir, name), 'utf8'))),
  }));
const knownCodes = new Set(
  benchmarksFileSchema.parse(sample).procedures.map((procedure) => procedure.tospCode),
);

describe('transcribed MOH bill data', () => {
  it('covers at least 3 demo procedures', () => {
    expect(bills.length).toBeGreaterThanOrEqual(3);
  });

  describe.each(bills)('$name', ({ name, bill }) => {
    it('is named after its TOSP code, which is in the committed benchmark sample', () => {
      expect(name).toBe(`${bill.tospCode.toLowerCase()}.json`);
      expect(knownCodes.has(bill.tospCode)).toBe(true);
    });

    it('has both a private and a public figure to compare', () => {
      const settings = bill.overall.map((row) => row.setting);
      expect(settings.some((setting) => setting.startsWith('private'))).toBe(true);
      expect(settings.some((setting) => setting.startsWith('public'))).toBe(true);
    });

    it('keeps every median inside its 25th to 75th percentile range', () => {
      const figures = [...bill.overall, ...bill.hospitals].map((row) => row.bill);
      expect(figures.filter(({ median, p25, p75 }) => median < p25 || median > p75)).toEqual([]);
    });
  });
});
