/**
 * The reading pipeline for one document: scrub personal data (T1), then extract fields (T2/T3).
 * A photo cannot be scrubbed as text; it goes to the on-device model as is and never leaves it.
 */
import type { OnDeviceScrubResult } from '../privacy/onDeviceScrub';
import {
  extractDocument,
  type DocumentInput,
  type DocumentReader,
  type ExtractionModel,
  type ExtractionResult,
} from './extractDocument';

export interface DocumentReading {
  scrub: OnDeviceScrubResult | null;
  extraction: ExtractionResult;
}

export async function readDocument(
  reader: DocumentReader,
  input: DocumentInput,
  deps: {
    model: ExtractionModel | null;
    scrub: (text: string) => Promise<OnDeviceScrubResult>;
  },
): Promise<DocumentReading> {
  if (input.kind === 'image') {
    return { scrub: null, extraction: await extractDocument(reader, input, deps.model) };
  }
  const scrub = await deps.scrub(input.text);
  const extraction = await extractDocument(reader, { kind: 'text', text: scrub.text }, deps.model);
  return { scrub, extraction };
}
