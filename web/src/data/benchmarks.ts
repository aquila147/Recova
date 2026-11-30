/**
 * The app's benchmark repository: Firestore when signed in and online, bundled data otherwise.
 * A Firestore read sends only the MOH procedure code; it is still listed in the privacy
 * receipt with its exact request, because it leaves the device.
 */
import { doc, getDoc } from 'firebase/firestore';
import { auth, firestore } from '../firebase';
import { privacyReceipt } from '../privacy/session';
import { createBenchmarkRepository, type BenchmarkRepository } from './benchmarkRepository';
import { loadBundledBenchmarks } from './bundledBenchmarks';

const FIRESTORE_TIMEOUT_MS = 2500;

// One read per procedure code per session: repeat lookups reuse it and add nothing to the receipt.
const reads = new Map<string, Promise<unknown>>();

function readBenchmarkDocument(tospCode: string): Promise<unknown> {
  let read = reads.get(tospCode);
  if (read === undefined) {
    read = fetchBenchmarkDocument(tospCode);
    reads.set(tospCode, read);
    // Offline fails before anything is sent, so it may be retried; other failures stay cached,
    // so a refused read is not repeated (and listed) on every recalculation.
    read.catch(() => {
      if (!navigator.onLine) reads.delete(tospCode);
    });
  }
  return read;
}

async function fetchBenchmarkDocument(tospCode: string): Promise<unknown> {
  if (!navigator.onLine) {
    throw new Error('this device is offline');
  }
  privacyReceipt.recordCloudCall({
    task: 'fetch-moh-benchmark',
    outcome: 'sent',
    payloadJson: JSON.stringify({ read: `benchmarks/${tospCode}` }),
    reason: 'Public MOH data for one procedure code; nothing about you.',
  });
  const timeout = new Promise<never>((_resolve, reject) => {
    setTimeout(() => {
      reject(new Error('Firestore took too long'));
    }, FIRESTORE_TIMEOUT_MS);
  });
  const snapshot = await Promise.race([getDoc(doc(firestore, 'benchmarks', tospCode)), timeout]);
  return snapshot.exists() ? snapshot.data() : null;
}

let repository: Promise<BenchmarkRepository> | null = null;

export function getBenchmarkRepository(): Promise<BenchmarkRepository> {
  repository ??= loadBundledBenchmarks().then((local) =>
    createBenchmarkRepository({
      local,
      readRemote: readBenchmarkDocument,
      isSignedIn: () => auth.currentUser !== null,
    }),
  );
  return repository;
}
