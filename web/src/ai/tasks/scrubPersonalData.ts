/**
 * T1 · Scrub personal data from a document before anything else reads it.
 *
 * Mode: ONLY_ON_DEVICE. Raw document text is the most sensitive input in the app (names, NRIC,
 * diagnosis), so it never goes to the cloud. Without an on-device model the scrub falls back to
 * regex only, and the result says so, so the app can warn and ask consent first.
 */
import { InferenceMode } from 'firebase/ai';
import type { PersonalVault } from '../../privacy/regexScrub';
import { scrubPersonalData, type OnDeviceScrubResult } from '../../privacy/onDeviceScrub';
import { createHybridModel, generateText } from '../hybridModel';
import { hasPromptApi } from '../onDeviceSupport';
import type { TextModel } from '../structuredOutput';

const model = createHybridModel(InferenceMode.ONLY_ON_DEVICE);
const onDeviceModel: TextModel = { generate: (prompt) => generateText(model, prompt) };

export function scrubDocument(
  rawText: string,
  existing?: PersonalVault,
): Promise<OnDeviceScrubResult> {
  return scrubPersonalData(rawText, hasPromptApi() ? onDeviceModel : null, existing);
}
