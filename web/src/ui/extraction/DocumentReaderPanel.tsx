import { DropZone } from './DropZone';
import { FieldReview } from './FieldReview';
import type { useDocumentReader } from './useDocumentReader';
import './extraction.css';

type Reader = ReturnType<typeof useDocumentReader>;

/** Add a document, watch it being read on the device, then check every field. */
export function DocumentReaderPanel({
  reader,
  sampleText,
  sampleLabel,
}: {
  reader: Reader;
  sampleText: string;
  sampleLabel: string;
}) {
  const { state, read, updateField } = reader;
  const busy = state.status === 'preparing' || state.status === 'reading';
  return (
    <div className="reader-panel">
      {state.status !== 'done' && (
        <DropZone
          busy={busy}
          sampleLabel={sampleLabel}
          onRead={(source) => void read(source)}
          onTrySample={() => void read({ kind: 'text', text: sampleText })}
        />
      )}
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
          {Array.from({ length: 6 }, (_, row) => (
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
        <>
          <FieldReview reading={state.reading} values={state.values} onChange={updateField} />
          <button type="button" className="link-button" onClick={reader.reset}>
            Use a different document
          </button>
        </>
      )}
    </div>
  );
}
