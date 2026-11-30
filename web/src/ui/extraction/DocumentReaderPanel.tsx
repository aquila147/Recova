import { FieldReview } from './FieldReview';
import { SourcePicker } from './SourcePicker';
import { useDocumentReader, type DocumentKind } from './useDocumentReader';
import './extraction.css';

const COPY: Record<DocumentKind, { title: string; intro: string }> = {
  policy: {
    title: 'Your coverage',
    intro:
      'Add your Integrated Shield Plan policy schedule. It is read on this device; your name, NRIC and policy number are hidden first.',
  },
  quote: {
    title: 'Your quote',
    intro:
      "Add the hospital's estimate. It is read on this device, and only the procedure name may later be matched in the cloud.",
  },
};

export function DocumentReaderPanel({ kind }: { kind: DocumentKind }) {
  const { state, read, updateField } = useDocumentReader(kind);
  const busy = state.status === 'preparing' || state.status === 'reading';
  const copy = COPY[kind];
  return (
    <section className="reader-panel" aria-labelledby={`${kind}-title`}>
      <h2 id={`${kind}-title`}>{copy.title}</h2>
      <p className="reader-panel__intro">{copy.intro}</p>
      <SourcePicker busy={busy} onRead={(source) => void read(source)} />
      {state.status === 'preparing' && (
        <div className="reader-panel__progress" role="status">
          Getting the on-device model ready… {Math.round(state.progress * 100)}%
          <progress value={state.progress} max={1} />
        </div>
      )}
      {state.status === 'reading' && (
        <div
          className="reader-panel__skeleton"
          role="status"
          aria-label="Reading your document on this device"
        >
          {Array.from({ length: 5 }, (_, row) => (
            <span key={row} className="reader-panel__skeleton-row" />
          ))}
        </div>
      )}
      {state.status === 'error' && (
        <p className="reader-panel__error" role="alert">
          {state.message}
        </p>
      )}
      {state.status === 'done' && (
        <FieldReview reading={state.reading} values={state.values} onChange={updateField} />
      )}
    </section>
  );
}
