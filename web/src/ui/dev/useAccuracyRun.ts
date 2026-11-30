import { useCallback, useState } from 'react';
import { describeOnDeviceError } from '../../ai/modelErrors';
import { prepareReader, readPolicy, readQuote } from '../../ai/tasks/readDocuments';
import type { AccuracyReport } from '../../extraction/accuracy';
import { loadExtractionFixtures, runAccuracy } from '../../extraction/fixtureRun';

export type AccuracyRunState =
  | { status: 'idle' }
  | { status: 'running'; done: number; total: number; manual: number }
  | { status: 'done'; report: AccuracyReport; manual: number }
  | { status: 'error'; message: string };

/** Runs the 10 fictional fixtures through the real T1 + T2/T3 pipeline in this browser. */
export function useAccuracyRun() {
  const [state, setState] = useState<AccuracyRunState>({ status: 'idle' });

  const run = useCallback(async () => {
    const fixtures = loadExtractionFixtures();
    let done = 0;
    let manual = 0;
    try {
      const ready = await prepareReader(() => undefined);
      if (!ready) {
        setState({
          status: 'error',
          message:
            'No on-device model in this browser. Use desktop Chrome with the Prompt API enabled.',
        });
        return;
      }
      setState({ status: 'running', done, total: fixtures.length, manual });
      const report = await runAccuracy(fixtures, async (fixture) => {
        const input = { kind: 'text' as const, text: fixture.text };
        const reading =
          fixture.kind === 'policy' ? await readPolicy(input) : await readQuote(input);
        done += 1;
        if (reading.extraction.mode === 'manual') manual += 1;
        setState({ status: 'running', done, total: fixtures.length, manual });
        return reading.extraction;
      });
      setState({ status: 'done', report, manual });
    } catch (error: unknown) {
      setState({
        status: 'error',
        message: `${describeOnDeviceError(error)}.`,
      });
    }
  }, []);

  return { state, run };
}
