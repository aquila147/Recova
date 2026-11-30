import type { WaterfallSegments } from '../../calc/waterfall';

export interface SegmentStyle {
  key: keyof WaterfallSegments;
  label: string;
  /** Token name; cash always uses the accent. */
  colour: string;
}

/** The order a bill is settled in, which is also the order the bar reads left to right. */
export const SEGMENTS: readonly SegmentStyle[] = [
  { key: 'medishieldLife', label: 'MediShield Life', colour: 'var(--segment-1)' },
  { key: 'integratedShieldPlan', label: 'Integrated Shield Plan', colour: 'var(--segment-2)' },
  { key: 'rider', label: 'Rider', colour: 'var(--segment-3)' },
  { key: 'medisave', label: 'MediSave', colour: 'var(--segment-4)' },
  { key: 'cash', label: 'You pay in cash', colour: 'var(--accent)' },
];
