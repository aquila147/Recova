import { useId, useState, type SyntheticEvent } from 'react';
import type { SourceInput } from './useDocumentReader';

type SourceKind = SourceInput['kind'];

const SOURCES: readonly { kind: SourceKind; label: string }[] = [
  { kind: 'text', label: 'Paste text' },
  { kind: 'pdf', label: 'PDF' },
  { kind: 'image', label: 'Photo' },
];

export function SourcePicker({
  busy,
  onRead,
}: {
  busy: boolean;
  onRead: (source: SourceInput) => void;
}) {
  const id = useId();
  const [kind, setKind] = useState<SourceKind>('text');
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (kind === 'text') onRead({ kind, text });
    else if (file !== null) onRead({ kind, file });
  };

  return (
    <form className="source-picker" onSubmit={submit}>
      <fieldset className="source-picker__choice">
        <legend className="visually-hidden">How to add your document</legend>
        {SOURCES.map((source) => (
          <label key={source.kind} className="source-picker__option">
            <input
              type="radio"
              name={`${id}-source`}
              value={source.kind}
              checked={kind === source.kind}
              onChange={() => {
                setKind(source.kind);
                setFile(null);
              }}
            />
            {source.label}
          </label>
        ))}
      </fieldset>

      {kind === 'text' ? (
        <label className="source-picker__field">
          <span>Document text</span>
          <textarea
            rows={8}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
            }}
          />
        </label>
      ) : (
        <label className="source-picker__field">
          <span>{kind === 'pdf' ? 'Choose a PDF' : 'Choose a JPEG or PNG photo'}</span>
          <input
            type="file"
            accept={kind === 'pdf' ? 'application/pdf' : 'image/jpeg,image/png'}
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
            }}
          />
        </label>
      )}

      <button
        type="submit"
        className="button"
        disabled={busy || (kind !== 'text' && file === null)}
      >
        Read on this device
      </button>
    </form>
  );
}
