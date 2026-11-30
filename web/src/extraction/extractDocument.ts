/**
 * T2/T3 core: read the fields of a policy or quote on the device.
 *
 * Text is split by section so each prompt fits the on-device limit; each reply is parsed,
 * validated and retried once; every number, date and code is checked against the document
 * ("null, never a guess"); a clearly labelled line can fill a gap the model left. Without an
 * on-device model the result is the manual-entry form, pre-filled by patterns, with the reason.
 * Document text is never sent to the cloud from here.
 */
import { z } from 'zod';
import { splitIntoSections } from '../ai/chunking';
import type { HybridAnswer } from '../ai/hybridModel';
import type { InferenceLabel } from '../ai/inferenceLabel';
import { describeOnDeviceError } from '../ai/modelErrors';
import { fillPrompt } from '../ai/promptFile';
import { generateStructured, type TextModel } from '../ai/structuredOutput';
import type { FieldSpec, FieldValue } from './fields';
import { isGrounded } from './grounding';
import { readFieldValue } from './values';

export interface ImageInput {
  mimeType: 'image/jpeg' | 'image/png';
  base64: string;
}

export type DocumentInput = { kind: 'text'; text: string } | { kind: 'image'; image: ImageInput };

export interface ExtractionModel extends TextModel {
  /** Present only when this browser's on-device model accepts images. */
  generateWithImage: ((prompt: string, image: ImageInput) => Promise<HybridAnswer>) | null;
}

export type FieldStatus =
  /** Read and, where checkable, found in the document. */
  | 'found'
  /** The document does not say; the user should fill it in. */
  | 'missing'
  /** The model gave a value that is not in the document, so it was dropped. */
  | 'not-in-document'
  /** The model gave something that is not a valid value for this field. */
  | 'unreadable';

export interface ExtractedField {
  spec: FieldSpec;
  value: FieldValue;
  status: FieldStatus;
  /** Who supplied the value: the on-device model, a labelled-line pattern, or nobody. */
  source: 'on-device' | 'pattern' | null;
}

export type ExtractionResult =
  | { mode: 'on-device'; fields: ExtractedField[]; inference: InferenceLabel; sections: number }
  | { mode: 'manual'; fields: ExtractedField[]; reason: string };

export interface DocumentReader {
  fields: readonly FieldSpec[];
  promptTemplate: string;
  prefill: (text: string) => Partial<Record<string, unknown>>;
}

const replySchema = z.record(z.string(), z.unknown());

const PREFILLED =
  'The form is pre-filled from clearly labelled lines; please check and complete it.';

function patternFields(reader: DocumentReader, text: string | null): ExtractedField[] {
  const raw = text === null ? {} : reader.prefill(text);
  return reader.fields.map((spec) => {
    const value = readFieldValue(spec, raw[spec.key]);
    const usable =
      value !== undefined && value !== null && text !== null && isGrounded(spec, value, text);
    return usable
      ? { spec, value, status: 'found', source: 'pattern' }
      : { spec, value: null, status: 'missing', source: null };
  });
}

interface Candidate {
  value: FieldValue | undefined;
  grounded: boolean;
}

function mergeField(
  spec: FieldSpec,
  candidates: readonly Candidate[],
  fallback: ExtractedField,
): ExtractedField {
  const accepted = candidates.find(
    (candidate) => candidate.value !== undefined && candidate.value !== null && candidate.grounded,
  );
  if (accepted?.value !== undefined && accepted.value !== null) {
    return { spec, value: accepted.value, status: 'found', source: 'on-device' };
  }
  if (fallback.status === 'found') return fallback;
  if (candidates.some((candidate) => candidate.value !== undefined && candidate.value !== null)) {
    return { spec, value: null, status: 'not-in-document', source: null };
  }
  if (candidates.some((candidate) => candidate.value === undefined)) {
    return { spec, value: null, status: 'unreadable', source: null };
  }
  return { spec, value: null, status: 'missing', source: null };
}

async function readSections(
  reader: DocumentReader,
  sections: readonly string[],
  ask: (prompt: string) => Promise<HybridAnswer>,
): Promise<
  { replies: Record<string, unknown>[]; inference: InferenceLabel } | { failure: string }
> {
  const replies: Record<string, unknown>[] = [];
  let inference: InferenceLabel | null = null;
  for (const section of sections) {
    const result = await generateStructured(
      { generate: ask },
      fillPrompt(reader.promptTemplate, { TEXT: section }),
      replySchema,
      {
        requireOnDevice: true,
      },
    );
    if (!result.ok) return { failure: result.reason };
    replies.push(result.data);
    inference = result.inference;
  }
  return inference === null
    ? { failure: 'The document had no readable text.' }
    : { replies, inference };
}

export async function extractDocument(
  reader: DocumentReader,
  input: DocumentInput,
  model: ExtractionModel | null,
): Promise<ExtractionResult> {
  const text = input.kind === 'text' ? input.text : null;
  const fallback = patternFields(reader, text);
  const manual = (reason: string): ExtractionResult => ({
    mode: 'manual',
    fields: fallback,
    reason,
  });

  if (model === null) {
    return manual(
      `This browser has no on-device model, so nothing was read automatically and nothing left this device. ${PREFILLED}`,
    );
  }
  const { generateWithImage } = model;
  if (input.kind === 'image' && generateWithImage === null) {
    return manual(
      "This browser's on-device model cannot read photos. Please paste the text or type the figures.",
    );
  }

  const sections =
    input.kind === 'text'
      ? splitIntoSections(input.text)
      : ['(The document is in the attached image.)'];
  const ask =
    input.kind === 'image' && generateWithImage !== null
      ? (prompt: string) => generateWithImage(prompt, input.image)
      : (prompt: string) => model.generate(prompt);

  let read;
  try {
    read = await readSections(reader, sections, ask);
  } catch (error: unknown) {
    return manual(
      `${describeOnDeviceError(error)}, so nothing was read automatically and nothing left this device. ${PREFILLED}`,
    );
  }
  if ('failure' in read) {
    return manual(
      `The on-device model gave no usable answer (${read.failure}). Nothing left this device. ${PREFILLED}`,
    );
  }

  const fields = reader.fields.map((spec, index) => {
    const candidates = read.replies.map((reply) => {
      const value = readFieldValue(spec, reply[spec.key]);
      // A photo has no text to check against; those values are shown for the user to confirm.
      const grounded =
        value === undefined || value === null || text === null || isGrounded(spec, value, text);
      return { value, grounded };
    });
    const backup = fallback[index] ?? {
      spec,
      value: null,
      status: 'missing' as const,
      source: null,
    };
    return mergeField(spec, candidates, backup);
  });
  return { mode: 'on-device', fields, inference: read.inference, sections: sections.length };
}
