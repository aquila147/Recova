import { describe, expect, it } from 'vitest';
import { medishieldLifeCoInsurance } from './medishieldLife';
import { dollarsToCents } from './money';
import { calculateRider, riderTypeFromPurchaseDate } from './rider';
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

  it('reproduces the AIA example: new rider, panel claim, you pay $9,500 and the rider $13,650', () => {
    const result = calculateRider({ ...aia, riderType: 'new', capApplies: true });
    expect(result.youPay).toBe(dollarsToCents(9500));
    expect(result.riderPays).toBe(dollarsToCents(13650));
  });

  it('never makes you pay more than the deductible and co-insurance', () => {
    const small = { claimable: dollarsToCents(4000), deductible: dollarsToCents(3500) };
    const result = calculateRider({
      ...small,
      coInsurance: dollarsToCents(50),
      riderType: 'legacy',
      capApplies: true,
    });
    expect(result.youPay).toBe(dollarsToCents(200));
    expect(result.riderPays).toBe(dollarsToCents(3350));
  });
});

describe('riderTypeFromPurchaseDate', () => {
  it('treats riders bought before 27 November 2025 as legacy', () => {
    expect(riderTypeFromPurchaseDate('2025-11-26')).toBe('legacy');
  });

  it('treats riders bought on or after 27 November 2025 as new', () => {
    expect(riderTypeFromPurchaseDate('2025-11-27')).toBe('new');
    expect(riderTypeFromPurchaseDate('2026-04-01')).toBe('new');
  });
});

describe('rules.v1.json', () => {
  it('lists exactly the figures still waiting for a source check', () => {
    const unverified = [
      'integratedShieldPlan.defaultCoInsuranceRate',
      'rider.legacyCoPaymentRate',
      'rider.legacyCoPaymentCapPerYear',
    ];
    for (const ref of unverified) {
      expect(resolveRuleRef(ref)?.verifiedOn).toBeNull();
    }
    expect(resolveRuleRef('medishieldLife.deductible.classA')?.verifiedOn).toBe('2026-11-30');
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
