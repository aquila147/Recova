/**
 * Builds Firebase AI Logic models with hybrid inference. Each task passes the InferenceMode
 * that matches how sensitive its input is (see "Hybrid AI design" in docs/HANDOVER.md).
 */
import { getGenerativeModel, type GenerativeModel, type InferenceMode } from 'firebase/ai';
import { ai } from '../firebase';
import { CLOUD_MODEL_NAME, labelInference, type InferenceLabel } from './inferenceLabel';

export function createHybridModel(
  mode: InferenceMode,
  options: { systemInstruction?: string } = {},
): GenerativeModel {
  return getGenerativeModel(ai, {
    mode,
    inCloudParams:
      options.systemInstruction === undefined
        ? { model: CLOUD_MODEL_NAME }
        : { model: CLOUD_MODEL_NAME, systemInstruction: options.systemInstruction },
  });
}

/**
 * Downloads Chrome's on-device model if needed. Must be called from a user gesture (a click),
 * because Chrome refuses to start the download otherwise.
 */
export async function prepareOnDeviceModel(
  model: GenerativeModel,
  onProgress: (fraction: number) => void,
): Promise<void> {
  await model.initializeDeviceModel(onProgress);
}

export interface HybridAnswer {
  text: string;
  inference: InferenceLabel;
}

export async function generateText(model: GenerativeModel, prompt: string): Promise<HybridAnswer> {
  const result = await model.generateContent(prompt);
  return {
    text: result.response.text(),
    inference: labelInference(result.response.inferenceSource),
  };
}

/** Sends a prompt with one JPEG or PNG image; the SDK passes it to the on-device model. */
export async function generateTextWithImage(
  model: GenerativeModel,
  prompt: string,
  image: { mimeType: string; base64: string },
): Promise<HybridAnswer> {
  const result = await model.generateContent([
    prompt,
    { type: 'inlineData', inlineData: { mimeType: image.mimeType, data: image.base64 } },
  ]);
  return {
    text: result.response.text(),
    inference: labelInference(result.response.inferenceSource),
  };
}
