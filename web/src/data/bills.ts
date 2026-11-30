/**
 * MOH bill amounts for the demo procedures, bundled with the app so comparisons work offline.
 * Used under the Singapore Open Data Licence v1.0 (see attribution.ts).
 */
import { billFileSchema, type BillFile } from './schemas';

const files = import.meta.glob<unknown>('../../../data/raw/bills/*.json', {
  eager: true,
  import: 'default',
});

const BILLS: ReadonlyMap<string, BillFile> = new Map(
  Object.values(files).map((raw) => {
    const bill = billFileSchema.parse(raw);
    return [bill.tospCode, bill];
  }),
);

export function billFor(tospCode: string): BillFile | null {
  return BILLS.get(tospCode) ?? null;
}
