import { InferenceSource } from 'firebase/ai';

/** The cloud model every hybrid task falls back to (or uses directly in cloud-only modes). */
export const CLOUD_MODEL_NAME = 'gemini-3.5-flash-lite';

/** Chrome's built-in model, reached through the Prompt API. */
export const ON_DEVICE_MODEL_NAME = 'Gemini Nano (Chrome built-in)';

export type InferenceLocation = 'on-device' | 'cloud';

export interface InferenceLabel {
  location: InferenceLocation;
  modelName: string;
}

/**
 * Turns the SDK's inference source into the label shown on every AI result.
 * The SDK leaves `inferenceSource` unset on cloud-only models, so a missing value means cloud.
 */
export function labelInference(source: InferenceSource | undefined): InferenceLabel {
  if (source === InferenceSource.ON_DEVICE) {
    return { location: 'on-device', modelName: ON_DEVICE_MODEL_NAME };
  }
  return { location: 'cloud', modelName: CLOUD_MODEL_NAME };
}
