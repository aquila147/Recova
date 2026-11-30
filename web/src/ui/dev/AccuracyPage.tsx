import type { FieldValue } from '../../extraction/fields';
import { useAccuracyRun } from './useAccuracyRun';
import './dev.css';

function show(value: FieldValue): string {
  return value === null ? '—' : String(value);
}

/** Developer page (dev server only): real on-device extraction accuracy over the fixtures. */
export function AccuracyPage() {
  const { state, run } = useAccuracyRun();
  return (
    <main className="dev-page">
      <h1>On-device extraction accuracy</h1>
      <p>
        Runs the 5 fictional policies and 5 fictional quotes through T1 scrubbing and T2/T3 reading
        on this device. Target: at least 90% of fields.
      </p>
      <button
        type="button"
        className="button button--primary"
        onClick={() => void run()}
        disabled={state.status === 'running'}
      >
        Run accuracy check
      </button>
      {state.status === 'running' && (
        <p role="status">
          Read {state.done} of {state.total} documents…
        </p>
      )}
      {state.status === 'error' && <p role="alert">{state.message}</p>}
      {state.status === 'done' && (
        <>
          <p className="dev-page__result figure" role="status">
            {(state.report.accuracy * 100).toFixed(1)}% of fields correct ({state.report.correct} of{' '}
            {state.report.total}).
            {state.manual > 0 && ` ${String(state.manual)} document(s) fell back to manual entry.`}
          </p>
          <table className="dev-page__table">
            <thead>
              <tr>
                <th scope="col">Document</th>
                <th scope="col">Field</th>
                <th scope="col">Expected</th>
                <th scope="col">Read</th>
              </tr>
            </thead>
            <tbody>
              {state.report.documents.flatMap((doc) =>
                doc.fields.map((field) => (
                  <tr
                    key={`${doc.name}-${field.key}`}
                    className={field.correct ? undefined : 'dev-page__miss'}
                  >
                    <td>{doc.name}</td>
                    <td>{field.key}</td>
                    <td className="figure">{show(field.expected)}</td>
                    <td className="figure">{show(field.actual)}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
          <details>
            <summary>Report as JSON</summary>
            <pre>{JSON.stringify(state.report, null, 2)}</pre>
          </details>
        </>
      )}
    </main>
  );
}
