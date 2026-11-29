export const WARD_TYPES = [
  'public-c',
  'public-b2',
  'public-b2plus',
  'public-b1',
  'public-a',
  'private',
  'day-public-subsidised',
  'day-public-unsubsidised',
  'day-private',
] as const;
export type WardType = (typeof WARD_TYPES)[number];

/** The highest ward an Integrated Shield Plan covers in full. */
export const WARD_ENTITLEMENTS = ['public-b1', 'public-a', 'private'] as const;
export type WardEntitlement = (typeof WARD_ENTITLEMENTS)[number];

export type DeductibleClass = 'classC' | 'classB' | 'classA' | 'daySurgery';

export function isDaySurgery(wardType: WardType): boolean {
  return wardType.startsWith('day-');
}

export function deductibleClassFor(wardType: WardType): DeductibleClass {
  switch (wardType) {
    case 'public-c':
      return 'classC';
    case 'public-b2':
    case 'public-b2plus':
    case 'public-b1':
      return 'classB';
    case 'public-a':
    case 'private':
      return 'classA';
    case 'day-public-subsidised':
    case 'day-public-unsubsidised':
    case 'day-private':
      return 'daySurgery';
  }
}

// Day surgery ranks with the inpatient ward it is billed like, so a Class A plan covers
// unsubsidised public day surgery but not private day surgery.
const WARD_RANK: Record<WardType, number> = {
  'public-c': 0,
  'day-public-subsidised': 0,
  'public-b2': 1,
  'public-b2plus': 2,
  'public-b1': 3,
  'public-a': 4,
  'day-public-unsubsidised': 4,
  private: 5,
  'day-private': 5,
};

export function exceedsEntitlement(wardType: WardType, entitlement: WardEntitlement): boolean {
  return WARD_RANK[wardType] > WARD_RANK[entitlement];
}
