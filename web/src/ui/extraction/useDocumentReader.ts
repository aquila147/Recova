import { useCallback, useState } from 'react';
import { prepareReader, readPolicy, readQuote } from '../../ai/tasks/readDocuments';
import type { DocumentInput } from '../../extraction/extractDocument';
import type { FieldValue } from '../../extraction/fields';
import { readImageFile } from '../../extraction/imageFile';
import { extractPdfText } from '../../extraction/pdfText';
import type { DocumentReading } from '../../extraction/readDocument';
import { privacyReceipt, rememberVault } from '../../privacy/session';

const DOCUMENT_NAMES: Record<DocumentKind, string> = { policy: 'policy', quote: 'quote' };

/** Lists the scrub and the read in the privacy receipt, and keeps what was hidden in the vault. */
function recordReading(kind: DocumentKind, reading: DocumentReading): void {
  const name = DOCUMENT_NAMES[kind];
  if (reading.scrub !== null) {
    rememberVault(reading.scrub.vault);
    privacyReceipt.recordOnDeviceStep({
      task: 'T1 scrub',
      label: `Hid personal details in your ${name}`,
      detail: `${String(reading.scrub.findings.length)} details replaced with placeholders such as [NRIC_1] before anything read the text.`,
      engine: reading.scrub.status === 'scrubbed' ? 'on-device-model' : 'patterns',
    });
  }
  const { extraction } = reading;
  privacyReceipt.recordOnDeviceStep({
    task: kind === 'policy' ? 'T2 read policy' : 'T3 read quote',
    label: `Read your ${name}`,
    detail:
      extraction.mode === 'on-device'
        ? `${String(extraction.fields.length)} fields read by ${extraction.inference.modelName}.`
        : 'Pre-filled from labelled lines for you to check; no model ran.',
    engine: extraction.mode === 'on-device' ? 'on-device-model' : 'patterns',
  });
}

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
        recordReading(kind, reading);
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
