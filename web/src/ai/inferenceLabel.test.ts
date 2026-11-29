import { InferenceSource } from 'firebase/ai';
import { describe, expect, it } from 'vitest';
import { CLOUD_MODEL_NAME, labelInference, ON_DEVICE_MODEL_NAME } from './inferenceLabel';

describe('labelInference', () => {
  it('labels on-device results with the built-in model', () => {
    expect(labelInference(InferenceSource.ON_DEVICE)).toEqual({
      location: 'on-device',
      modelName: ON_DEVICE_MODEL_NAME,
    });
  });

  it('labels cloud results with the cloud model', () => {
    expect(labelInference(InferenceSource.IN_CLOUD)).toEqual({
      location: 'cloud',
      modelName: CLOUD_MODEL_NAME,
    });
  });

  it('treats a missing source as cloud', () => {
    expect(labelInference(undefined).location).toBe('cloud');
  });
});
