/**
 * T2 · Read the policy schedule, and T3 · Read the hospital quote.
 *
 * Mode: ONLY_ON_DEVICE. Policies and quotes describe a person's health and insurance; they are
 * read only on the device, from text already scrubbed by T1, or from a photo that never leaves
 * it. With no on-device model the app shows a pre-filled manual-entry form instead; document
 * text is never sent to the cloud.
 */
import { InferenceMode } from 'firebase/ai';
import type { DocumentInput, ExtractionModel } from '../../extraction/extractDocument';
import { readDocument, type DocumentReading } from '../../extraction/readDocument';
import { POLICY_READER, QUOTE_READER } from '../../extraction/readers';
import type { PersonalVault } from '../../privacy/regexScrub';
import {
  createHybridModel,
  generateText,
  generateTextWithImage,
  prepareOnDeviceModel,
} from '../hybridModel';
import { hasPromptApi, supportsImageInput } from '../onDeviceSupport';
import { scrubDocument } from './scrubPersonalData';

const model = createHybridModel(InferenceMode.ONLY_ON_DEVICE);

/**
 * Downloads Chrome's on-device model if needed; call it from the click that starts reading.
 * Resolves false when this browser has no on-device model, so the app can offer manual entry.
 */
export async function prepareReader(onProgress: (fraction: number) => void): Promise<boolean> {
  if (!hasPromptApi()) return false;
  await prepareOnDeviceModel(model, onProgress);
  return true;
}

async function extractionModel(): Promise<ExtractionModel | null> {
  if (!hasPromptApi()) return null;
  const canReadImages = await supportsImageInput();
  return {
    generate: (prompt) => generateText(model, prompt),
    generateWithImage: canReadImages
      ? (prompt, image) => generateTextWithImage(model, prompt, image)
      : null,
  };
}

export async function readPolicy(
  input: DocumentInput,
  vault?: PersonalVault,
): Promise<DocumentReading> {
  return readDocument(POLICY_READER, input, {
    model: await extractionModel(),
    scrub: (text) => scrubDocument(text, vault),
  });
}

export async function readQuote(
  input: DocumentInput,
  vault?: PersonalVault,
): Promise<DocumentReading> {
  return readDocument(QUOTE_READER, input, {
    model: await extractionModel(),
    scrub: (text) => scrubDocument(text, vault),
  });
}
