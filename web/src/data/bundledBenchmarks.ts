/**
 * The benchmark data shipped inside the app. The full generated file exists only when the build
 * ran with the MOH workbook present, so it is matched with a glob, which tolerates its absence;
 * the committed sample is always there.
 */
import sample from '../../../shared/data/sample/benchmarks.sample.json';
import { selectLocalBenchmarks, type LocalBenchmarks } from './benchmarkRepository';

const generated = import.meta.glob<unknown>('../../../shared/data/generated/benchmarks.json', {
  import: 'default',
});

export async function loadBundledBenchmarks(): Promise<LocalBenchmarks> {
  const loadFull = Object.values(generated)[0];
  const full = loadFull === undefined ? undefined : await loadFull();
  return selectLocalBenchmarks(full, sample);
}
