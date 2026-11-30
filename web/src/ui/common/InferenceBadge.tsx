import { Cloud, Lock } from 'lucide-react';
import type { InferenceLabel } from '../../ai/inferenceLabel';
import './common.css';

/** Shown on every AI result: where it ran, and which model. */
export function InferenceBadge({ inference }: { inference: InferenceLabel }) {
  const onDevice = inference.location === 'on-device';
  const Icon = onDevice ? Lock : Cloud;
  return (
    <span
      className={`inference-badge inference-badge--${inference.location}`}
      title={inference.modelName}
    >
      <Icon aria-hidden="true" size={14} strokeWidth={1.75} />
      {onDevice ? 'On this device' : 'Cloud'}
      <span className="visually-hidden">, {inference.modelName}</span>
    </span>
  );
}
