import { useCallback, useState } from 'react';
import { prepareReader, readPolicy, readQuote } from '../../ai/tasks/readDocuments';
import type { DocumentInput } from '../../extraction/extractDocument';
import type { FieldValue } from '../../extraction/fields';
import { readImageFile } from '../../extraction/imageFile';
import { extractPdfText } from '../../extraction/pdfText';
import type { DocumentReading } from '../../extraction/readDocument';

export type DocumentKind = 'policy' | 'quote';

export type SourceInput =
  { kind: 'text'; text: string } | { kind: 'pdf'; file: File } | { kind: 'image'; file: File };

export type ReaderState =
  | { status: 'idle' }
  | { status: 'preparing'; progress: number }
  | { status: 'reading' }
  | { status: 'done'; reading: DocumentReading; values: Record<string, FieldValue> }
  | { status: 'error'; message: string };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function toDocumentInput(source: SourceInput): Promise<DocumentInput | string> {
  switch (source.kind) {
    case 'text':
      return source.text.trim() === ''
        ? 'Paste the text of your document first.'
        : { kind: 'text', text: source.text };
    case 'pdf': {
      const text = await extractPdfText(source.file);
      return text.trim() === ''
        ? 'This PDF has no selectable text (it may be a scan). Take a photo of it instead, or paste the text.'
        : { kind: 'text', text };
    }
    case 'image': {
      const image = await readImageFile(source.file);
      return image === null ? 'Choose a JPEG or PNG photo.' : { kind: 'image', image };
    }
  }
}

export function useDocumentReader(kind: DocumentKind) {
  const [state, setState] = useState<ReaderState>({ status: 'idle' });

  const read = useCallback(
    async (source: SourceInput) => {
      try {
        setState({ status: 'preparing', progress: 0 });
        // Must start inside the click: Chrome only downloads the model after a user gesture.
        await prepareReader((progress) => {
          setState({ status: 'preparing', progress });
        }).catch((error: unknown) => {
          // No model, or it failed to load: reading continues and ends in manual entry.
          console.warn('On-device model not ready', error);
        });
        setState({ status: 'reading' });
        const input = await toDocumentInput(source);
        if (typeof input === 'string') {
          setState({ status: 'error', message: input });
          return;
        }
        const reading = kind === 'policy' ? await readPolicy(input) : await readQuote(input);
        const values = Object.fromEntries(
          reading.extraction.fields.map((field) => [field.spec.key, field.value]),
        );
        setState({ status: 'done', reading, values });
      } catch (error: unknown) {
        setState({
          status: 'error',
          message: `Could not read this document: ${errorMessage(error)}`,
        });
      }
    },
    [kind],
  );

  const updateField = useCallback((key: string, value: FieldValue) => {
    setState((current) =>
      current.status === 'done'
        ? { ...current, values: { ...current.values, [key]: value } }
        : current,
    );
  }, []);

  const reset = useCallback(() => {
    setState({ status: 'idle' });
  }, []);

  return { state, read, updateField, reset };
}
