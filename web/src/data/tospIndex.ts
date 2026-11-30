import type { ProcedureBenchmark, TospIndexEntry } from './schemas';

/** The slice of each procedure the on-device search needs. */
export function toTospIndex(procedures: readonly ProcedureBenchmark[]): TospIndexEntry[] {
  return procedures.map(({ tospCode, description, table, bodyParts, hospital }) => ({
    code: tospCode,
    description,
    table,
    bodyParts,
    common: hospital.length > 0,
  }));
}
