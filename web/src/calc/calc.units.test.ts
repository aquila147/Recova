import { describe, expect, it } from 'vitest';
import { medishieldLifeCoInsurance } from './medishieldLife';
import { dollarsToCents } from './money';
import { calculateRider, resolveRiderDesign, riderDesignFromPurchaseDate } from './rider';
import { resolveRuleRef } from './ruleRefs';
import { rules } from './rules';
import { formatDollars } from './steps';

describe('medishieldLifeCoInsurance', () => {
  it('charges nothing when the claim is within the deductible', () => {
    expect(medishieldLifeCoInsurance(dollarsToCents(1500), dollarsToCents(1500))).toBe(0);
  });

  it('measures the bands on the claimable amount including the deductible', () => {
    // $3,500 deductible leaves $1,500 of the first $5,000 band: 10% of $1,500.
    expect(medishieldLifeCoInsurance(dollarsToCents(5000), dollarsToCents(3500))).toBe(
      dollarsToCents(150),
    );
  });

  it('applies all three bands', () => {
    // 10% × 3,000 + 5% × 5,000 + 3% × 11,740 = 300 + 250 + 352.20
    expect(medishieldLifeCoInsurance(dollarsToCents(21740), dollarsToCents(2000))).toBe(
      dollarsToCents(902.2),
    );
  });
});

describe('calculateRider', () => {
  const aia = {
    claimable: dollarsToCents(200000),
    deductible: dollarsToCents(3500),
    coInsurance: dollarsToCents(19650),
  };

  const newDesign = { purchasedOn: null, riderDesign: 'new' as const };
  const legacyDesign = { purchasedOn: null, riderDesign: 'legacy' as const };

  it('reproduces the AIA example: new rider, panel claim, you pay $9,500 and the rider $13,650', () => {
    const result = calculateRider({ ...aia, rider: newDesign, capApplies: true });
    expect(result.youPay).toBe(dollarsToCents(9500));
    expect(result.riderPays).toBe(dollarsToCents(13650));
  });

  it('never makes you pay more than the deductible and co-insurance', () => {
    const small = { claimable: dollarsToCents(4000), deductible: dollarsToCents(3500) };
    const result = calculateRider({
      ...small,
      coInsurance: dollarsToCents(50),
      rider: legacyDesign,
      capApplies: true,
    });
    expect(result.youPay).toBe(dollarsToCents(200));
    expect(result.riderPays).toBe(dollarsToCents(3350));
  });

  it('pays nothing without a rider', () => {
    const result = calculateRider({ ...aia, rider: null, capApplies: true });
    expect(result.riderPays).toBe(0);
    expect(result.youPay).toBe(dollarsToCents(23150));
  });
});

describe('rider design', () => {
  it('treats riders bought up to 31 March 2026 as legacy, including those from 27 November 2025', () => {
    expect(riderDesignFromPurchaseDate('2025-11-26')).toBe('legacy');
    expect(riderDesignFromPurchaseDate('2025-12-15')).toBe('legacy');
    expect(riderDesignFromPurchaseDate('2026-03-31')).toBe('legacy');
  });

  it('treats riders bought on or after 1 April 2026 as new', () => {
    expect(riderDesignFromPurchaseDate('2026-04-01')).toBe('new');
  });

  it("lets the user's own answer win over the purchase date", () => {
    expect(resolveRiderDesign({ purchasedOn: '2025-12-15', riderDesign: 'new' })).toMatchObject({
      design: 'new',
      assumed: false,
    });
  });

  it('assumes legacy, and says so, when neither date nor design is known', () => {
    expect(resolveRiderDesign({ purchasedOn: null, riderDesign: null })).toMatchObject({
      design: 'legacy',
      assumed: true,
    });
  });
});

describe('rules.v1.json', () => {
  it('has every figure verified against its source', () => {
    const dates = JSON.stringify(rules).match(/"verifiedOn":"[^"]+"/g) ?? [];
    const sources = JSON.stringify(rules).match(/"source":"[^"]+"/g) ?? [];
    expect(dates).toHaveLength(sources.length);
    expect(resolveRuleRef('rider.legacyCoPaymentCapPerYear')?.verifiedOn).toBe('2026-11-30');
  });

  it('cites an https source for every figure', () => {
    const sources = JSON.stringify(rules).match(/"source":"[^"]+"/g) ?? [];
    expect(sources.length).toBeGreaterThan(20);
    expect(sources.every((source) => source.startsWith('"source":"https://'))).toBe(true);
  });
});

describe('formatDollars', () => {
  it('formats cents as Singapore dollars', () => {
    expect(formatDollars(dollarsToCents(1234567.8))).toBe('S$1,234,567.80');
    expect(formatDollars(0)).toBe('S$0.00');
  });
});
