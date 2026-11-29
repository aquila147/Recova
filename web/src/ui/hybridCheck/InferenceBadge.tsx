import type { InferenceLabel } from '../../ai/inferenceLabel';

export function InferenceBadge({ inference }: { inference: InferenceLabel }) {
  const place = inference.location === 'on-device' ? 'On-device' : 'Cloud';
  return (
    <span className={`badge badge--${inference.location}`}>
      {place} · {inference.modelName}
    </span>
  );
}
