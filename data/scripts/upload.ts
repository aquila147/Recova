/**
 * Uploads the generated MOH benchmarks and the transcribed bill data to Firestore, where the
 * app reads them (read-only for clients; see firestore.rules).
 *
 *   benchmarks/{tospCode}                    surgeon, anaesthetist and hospital fee ranges
 *   meta/benchmarks                          source, download date, inpatient attendance fees
 *   bills/{tospCode}                         source, period and the overall median bills
 *   bills/{tospCode}/hospitals/{hospitalId}  median bill per hospital and ward
 *
 * Usage:
 *   npm run upload -w data -- --dry-run   validate and count, write nothing
 *   npm run upload -w data                write, using Application Default Credentials
 *                                         (gcloud auth application-default login)
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import {
  benchmarksFileSchema,
  billFileSchema,
  type BenchmarksFile,
  type BillFile,
} from '../../web/src/data/schemas.ts';

const PROJECT_ID = 'recova-d0036';
const BATCH_LIMIT = 500;

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

interface PendingWrite {
  path: string;
  data: Record<string, unknown>;
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function loadBenchmarks(): BenchmarksFile {
  const path = join(repoRoot, 'shared', 'data', 'generated', 'benchmarks.json');
  return benchmarksFileSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
}

function loadBills(): BillFile[] {
  const dir = join(repoRoot, 'data', 'raw', 'bills');
  return readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .map((name) => billFileSchema.parse(JSON.parse(readFileSync(join(dir, name), 'utf8'))));
}

function plannedWrites(benchmarks: BenchmarksFile, bills: readonly BillFile[]): PendingWrite[] {
  const writes: PendingWrite[] = [
    {
      path: 'meta/benchmarks',
      data: { source: benchmarks.source, inpatientAttendance: benchmarks.inpatientAttendance },
    },
    ...benchmarks.procedures.map((procedure) => ({
      path: `benchmarks/${procedure.tospCode}`,
      data: { ...procedure },
    })),
  ];
  for (const bill of bills) {
    const { hospitals, ...summary } = bill;
    writes.push({ path: `bills/${bill.tospCode}`, data: summary });
    for (const row of hospitals) {
      const id = slug([row.hospital, row.sector, row.careSetting, row.ward ?? ''].join(' '));
      writes.push({ path: `bills/${bill.tospCode}/hospitals/${id}`, data: { ...row } });
    }
  }
  return writes;
}

async function commit(db: Firestore, writes: readonly PendingWrite[]): Promise<void> {
  for (let start = 0; start < writes.length; start += BATCH_LIMIT) {
    const batch = db.batch();
    for (const write of writes.slice(start, start + BATCH_LIMIT)) {
      batch.set(db.doc(write.path), write.data);
    }
    await batch.commit();
    console.log(
      `Wrote ${String(Math.min(start + BATCH_LIMIT, writes.length))}/${String(writes.length)}`,
    );
  }
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  const writes = plannedWrites(loadBenchmarks(), loadBills());
  const duplicatePaths = writes.length - new Set(writes.map((write) => write.path)).size;
  if (duplicatePaths > 0) {
    throw new Error(`${String(duplicatePaths)} documents share a path; check hospital ids.`);
  }

  if (dryRun) {
    console.log(`Dry run: ${String(writes.length)} documents validated, nothing written.`);
    return;
  }
  initializeApp({ credential: applicationDefault(), projectId: PROJECT_ID });
  await commit(getFirestore(), writes);
  console.log('Upload complete.');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
