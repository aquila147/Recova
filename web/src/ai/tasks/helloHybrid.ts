/**
 * Phase 0 smoke test for hybrid inference.
 *
 * Mode: PREFER_ON_DEVICE. The prompt holds no personal data, so falling back to the cloud is
 * safe; the point is to prove both paths work and that the result reports where it ran.
 */
import { InferenceMode } from 'firebase/ai';
import {
  createHybridModel,
  generateText,
  prepareOnDeviceModel,
  type HybridAnswer,
} from '../hybridModel';

const PROMPT = 'Say hello to a patient in Singapore in one short, friendly sentence.';

const model = createHybridModel(InferenceMode.PREFER_ON_DEVICE);

export function prepareHelloModel(onProgress: (fraction: number) => void): Promise<void> {
  return prepareOnDeviceModel(model, onProgress);
}

export function runHelloHybrid(): Promise<HybridAnswer> {
  return generateText(model, PROMPT);
}
