/**
 * Where MOH benchmark figures come from, in order of preference:
 *   1. Firestore (the full, current dataset), when the user is signed in
 *   2. the full bundled copy, when this build was made with the MOH workbook present
 *   3. the committed sample of demo procedures, so a fresh clone still works
 * Every lookup says which source answered and, after a fallback, why.
 */
import {
  benchmarksFileSchema,
  procedureBenchmarkSchema,
  type BenchmarksFile,
  type FeeRange,
  type ProcedureBenchmark,
  type TospIndexEntry,
} from './schemas';
import { toTospIndex } from './tospIndex';

export type LocalBenchmarkSource = 'bundled-full' | 'bundled-sample';
export type BenchmarkSource = 'firestore' | LocalBenchmarkSource;

export interface LocalBenchmarks {
  benchmarks: BenchmarksFile;
  source: LocalBenchmarkSource;
}

/** Reads one procedure document; resolves null when it does not exist. */
export type RemoteBenchmarkReader = (tospCode: string) => Promise<unknown>;

export interface BenchmarkLookup {
  benchmark: ProcedureBenchmark | null;
  source: BenchmarkSource;
  /** Set when Firestore was tried and could not answer. */
  fallbackReason: string | null;
}

export interface BenchmarkRepository {
  localSource: LocalBenchmarkSource;
  tospIndex(): TospIndexEntry[];
  /** MOH's general-ward inpatient attendance fee per day (office hours), excluding GST. */
  attendancePerDay(): FeeRange | null;
  getProcedure(tospCode: string): Promise<BenchmarkLookup>;
}

/** Prefers the full generated data when the build has it; otherwise the committed sample. */
export function selectLocalBenchmarks(full: unknown, sample: unknown): LocalBenchmarks {
  if (full !== undefined) {
    return { benchmarks: benchmarksFileSchema.parse(full), source: 'bundled-full' };
  }
  return { benchmarks: benchmarksFileSchema.parse(sample), source: 'bundled-sample' };
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createBenchmarkRepository(options: {
  local: LocalBenchmarks;
  readRemote: RemoteBenchmarkReader | null;
  isSignedIn: () => boolean;
}): BenchmarkRepository {
  const { local, readRemote, isSignedIn } = options;
  const byCode = new Map(local.benchmarks.procedures.map((p) => [p.tospCode, p]));

  function fromLocal(tospCode: string, fallbackReason: string | null): BenchmarkLookup {
    return { benchmark: byCode.get(tospCode) ?? null, source: local.source, fallbackReason };
  }

  return {
    localSource: local.source,
    tospIndex: () => toTospIndex(local.benchmarks.procedures),
    attendancePerDay: () =>
      local.benchmarks.inpatientAttendance.find((row) => /general ward/i.test(row.wardType))
        ?.officeHoursPerDay ?? null,
    async getProcedure(tospCode) {
      if (readRemote === null || !isSignedIn()) {
        return fromLocal(tospCode, null);
      }
      try {
        const document = await readRemote(tospCode);
        if (document === null) {
          return fromLocal(tospCode, `Firestore has no benchmark for ${tospCode}.`);
        }
        const parsed = procedureBenchmarkSchema.safeParse(document);
        if (!parsed.success) {
          return fromLocal(tospCode, `Firestore benchmark for ${tospCode} failed validation.`);
        }
        return { benchmark: parsed.data, source: 'firestore', fallbackReason: null };
      } catch (error: unknown) {
        return fromLocal(tospCode, `Firestore unavailable: ${describeError(error)}`);
      }
    },
  };
}
