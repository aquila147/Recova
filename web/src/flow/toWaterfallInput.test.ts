import { describe, expect, it } from 'vitest';
import { dollarsToCents } from '../calc/money';
import { DEMO_RESULT, sampleTableFor } from './demoCase';
import { toWaterfallInput } from './toWaterfallInput';

describe('the welcome-screen example (sample ACL documents)', () => {
  it('splits the S$28,520 quote the way the calculator does', () => {
    // Hand-checked: IP pays 28,520 − 3,500 deductible − 2,502 co-insurance = 22,518; the new
    // rider pays half the co-insurance (5% co-payment of 25,020 = 1,251); MediSave covers
    // S$1,130 for the day plus S$2,770 for a table 5C operation; cash is the rest.
    expect(DEMO_RESULT.grossBill).toBe(dollarsToCents(28520));
    expect(DEMO_RESULT.segments).toEqual({
      medishieldLife: 0,
      integratedShieldPlan: dollarsToCents(22518),
      rider: dollarsToCents(1251),
      medisave: dollarsToCents(3900),
      cash: dollarsToCents(851),
    });
  });
});

describe('toWaterfallInput', () => {
  const quote = {
    wardType: 'private',
    tospCode: 'SB701K',
    lengthOfStayDays: 1,
    hospitalCharges: 16200,
    surgeonFee: 9800,
    anaesthetistFee: null,
    attendanceFee: null,
    panelDoctor: null,
    preAuthorised: null,
  };

  it('lists what the calculator cannot do without, instead of guessing', () => {
    const result = toWaterfallInput({
      coverage: { kind: 'integrated-shield-plan', policy: { wardEntitlement: null } },
      quote: { ...quote, wardType: null, tospCode: null },
      tableFor: sampleTableFor,
    });
    expect(result).toEqual({
      ok: false,
      missing: [
        'Ward type on your quote',
        'The procedure, matched to its MOH code',
        'Ward entitlement on your policy',
      ],
    });
  });

  it('states every default it uses', () => {
    const result = toWaterfallInput({
      coverage: { kind: 'medishield-life-only' },
      quote,
      tableFor: sampleTableFor,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input.claim).toEqual({ panelDoctor: false, preAuthorised: false });
    expect(result.input.admission.charges).toMatchObject({ anaesthetist: 0, attendance: 0 });
    expect(result.notes.join(' ')).toMatch(/assumed not/);
  });

  it('treats a missing day-surgery stay as one day', () => {
    const result = toWaterfallInput({
      coverage: { kind: 'medishield-life-only' },
      quote: { ...quote, wardType: 'day-private', lengthOfStayDays: null },
      tableFor: sampleTableFor,
    });
    expect(result.ok && result.input.admission.days).toBe(1);
  });
});
