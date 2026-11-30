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
 *   npm run upload -w data                write, using Application Default Credentials: either
 *                                         GOOGLE_APPLICATION_CREDENTIALS pointing at a service-
 *                                         account key, or gcloud auth application-default login
 *
 * The key's path and contents are never printed or stored: errors are redacted before output.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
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

const generatedFile = join(repoRoot, 'shared', 'data', 'generated', 'benchmarks.json');
const sampleFile = join(repoRoot, 'shared', 'data', 'sample', 'benchmarks.sample.json');

function loadBenchmarks(path: string): BenchmarksFile {
  return benchmarksFileSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
}

/** Removes anything that could reveal the credentials: the key's path, file name or contents. */
function redactSecrets(message: string): string {
  const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  let redacted = message.replace(
    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
    '[private key]',
  );
  if (keyPath !== undefined && keyPath !== '') {
    // Node may report the path resolved, with either slash style, or just a parent folder.
    const forms = [keyPath, resolve(keyPath), dirname(keyPath), dirname(resolve(keyPath))].flatMap(
      (form) => [form, form.replaceAll('\\', '/'), form.replaceAll('/', '\\')],
    );
    const secrets = [...new Set([...forms, basename(keyPath)])]
      .filter((secret) => secret.length > 3)
      .sort((left, right) => right.length - left.length);
    for (const secret of secrets) {
      redacted = redacted.split(secret).join('[credentials file]');
    }
  }
  return redacted
    .replace(/"private_key(_id)?"\s*:\s*"[^"]*"/g, '"private_key": "[redacted]"')
    .replace(/[^\s"']*-firebase-adminsdk-[^\s"']*\.json/g, '[credentials file]');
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
  const hasFullData = existsSync(generatedFile);
  if (!hasFullData && !dryRun) {
    throw new Error(
      'The full benchmarks have not been built. Download the MOH workbook into data/raw/ and run npm run data:build first.',
    );
  }
  const writes = plannedWrites(
    loadBenchmarks(hasFullData ? generatedFile : sampleFile),
    loadBills(),
  );
  const duplicatePaths = writes.length - new Set(writes.map((write) => write.path)).size;
  if (duplicatePaths > 0) {
    throw new Error(`${String(duplicatePaths)} documents share a path; check hospital ids.`);
  }

  if (dryRun) {
    const data = hasFullData ? 'full benchmarks' : 'committed sample (full data not built)';
    console.log(
      `Dry run: ${String(writes.length)} documents validated from the ${data}; nothing written.`,
    );
    return;
  }
  const usingKeyFile = (process.env.GOOGLE_APPLICATION_CREDENTIALS ?? '') !== '';
  console.log(
    usingKeyFile
      ? 'Using the service-account key named by GOOGLE_APPLICATION_CREDENTIALS.'
      : 'Using gcloud Application Default Credentials.',
  );
  initializeApp({ credential: applicationDefault(), projectId: PROJECT_ID });
  await commit(getFirestore(), writes);
  console.log('Upload complete.');
}

main().catch((error: unknown) => {
  // Print only a redacted message: error objects from the Admin SDK can carry credential details.
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Upload failed: ${redactSecrets(message)}`);
  process.exitCode = 1;
});
