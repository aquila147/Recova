/** The app's benchmark repository: Firestore when signed in, bundled data otherwise. */
import { doc, getDoc } from 'firebase/firestore';
import { auth, firestore } from '../firebase';
import { createBenchmarkRepository, type BenchmarkRepository } from './benchmarkRepository';
import { loadBundledBenchmarks } from './bundledBenchmarks';

async function readBenchmarkDocument(tospCode: string): Promise<unknown> {
  const snapshot = await getDoc(doc(firestore, 'benchmarks', tospCode));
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
