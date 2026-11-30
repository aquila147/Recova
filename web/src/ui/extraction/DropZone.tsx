import { FileUp } from 'lucide-react';
import { useId, useRef, useState, type DragEvent } from 'react';
import type { SourceInput } from './useDocumentReader';

function sourceForFile(file: File): SourceInput | null {
  if (file.type === 'application/pdf') return { kind: 'pdf', file };
  if (file.type === 'image/jpeg' || file.type === 'image/png') return { kind: 'image', file };
  return null;
}

/** One place to give us a document: drop or choose a PDF or photo, or paste its text. */
export function DropZone({
  busy,
  sampleLabel,
  onRead,
  onTrySample,
}: {
  busy: boolean;
  sampleLabel: string;
  onRead: (source: SourceInput) => void;
  onTrySample: () => void;
}) {
  const inputId = useId();
  const textId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const take = (file: File | undefined) => {
    if (file === undefined) return;
    const source = sourceForFile(file);
    if (source === null) {
      setProblem('Choose a PDF, a JPEG or a PNG.');
      return;
    }
    setProblem(null);
    onRead(source);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (!busy) take(event.dataTransfer.files[0]);
  };

  return (
    <div className="drop-zone">
      <div
        className={`drop-zone__target${dragging ? ' drop-zone__target--active' : ''}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => {
          setDragging(false);
        }}
        onDrop={onDrop}
      >
        <FileUp aria-hidden="true" size={22} strokeWidth={1.5} />
        <p className="drop-zone__prompt">Drop a PDF or photo, or paste text</p>
        <div className="drop-zone__actions">
          <label htmlFor={inputId} className="button button--primary">
            Choose a file
          </label>
          <input
            ref={fileInput}
            id={inputId}
            className="visually-hidden"
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            disabled={busy}
            onChange={(event) => {
              take(event.target.files?.[0]);
              if (fileInput.current !== null) fileInput.current.value = '';
            }}
          />
          <button
            type="button"
            className="button button--quiet"
            aria-expanded={pasting}
            aria-controls={textId}
            onClick={() => {
              setPasting(!pasting);
            }}
          >
            Paste text instead
          </button>
        </div>
        {problem !== null && (
          <p className="drop-zone__problem" role="alert">
            {problem}
          </p>
        )}
      </div>

      {pasting && (
        <form
          id={textId}
          className="drop-zone__paste"
          onSubmit={(event) => {
            event.preventDefault();
            onRead({ kind: 'text', text });
          }}
        >
          <label>
            <span>Document text</span>
            <textarea
              rows={7}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
              }}
            />
          </label>
          <button
            type="submit"
            className="button button--primary"
            disabled={busy || text.trim() === ''}
          >
            Read on this device
          </button>
        </form>
      )}

      <button type="button" className="link-button" disabled={busy} onClick={onTrySample}>
        {sampleLabel}
      </button>
    </div>
  );
}
