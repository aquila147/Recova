import type { WaterfallSegments } from '../../calc/waterfall';

export interface SegmentStyle {
  key: keyof WaterfallSegments;
  label: string;
  /** Short name drawn on the bar when the segment is wide enough. */
  short: string;
  /** CSS class giving the fill; each is distinct by shade or pattern, not only by colour. */
  fill: string;
  /** Whether on-bar text should be light (on a dark fill). */
  darkFill: boolean;
}

/** The order a bill is settled in, which is also the order the bar reads left to right. */
export const SEGMENTS: readonly SegmentStyle[] = [
  {
    key: 'medishieldLife',
    label: 'MediShield Life',
    short: 'MediShield',
    fill: 'fill--medishield',
    darkFill: true,
  },
  {
    key: 'integratedShieldPlan',
    label: 'Integrated Shield Plan',
    short: 'Shield plan',
    fill: 'fill--plan',
    darkFill: true,
  },
  { key: 'rider', label: 'Rider', short: 'Rider', fill: 'fill--rider', darkFill: false },
  {
    key: 'medisave',
    label: 'MediSave',
    short: 'MediSave',
    fill: 'fill--medisave',
    darkFill: false,
  },
  { key: 'cash', label: 'You pay in cash', short: 'Cash', fill: 'fill--cash', darkFill: true },
];

/** With a Shield plan, MediShield Life is part of the plan's payout, so say so. */
export function segmentLabel(segment: SegmentStyle, hasShieldPlan: boolean): string {
  return segment.key === 'medishieldLife' && hasShieldPlan
    ? 'MediShield Life (included in your Shield plan)'
    : segment.label;
}
