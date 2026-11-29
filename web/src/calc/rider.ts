/**
 * Rider share of the plan deductible and co-insurance.
 *
 * Legacy riders (bought before the new framework) cover the deductible and co-insurance; you pay
 * a co-payment on the claimable bill. New riders never cover the deductible; you pay it plus a
 * co-payment on the rest. The yearly co-payment cap applies to panel or pre-authorised claims.
 */
import type { RiderType } from './input';
import { applyRate, dollarsToCents, type Cents } from './money';
import { rules } from './rules';
import { formatDollars, formatPercent, type CalculationStep } from './steps';

export interface RiderInput {
  riderType: RiderType;
  capApplies: boolean;
  claimable: Cents;
  deductible: Cents;
  coInsurance: Cents;
}

export interface RiderResult {
  riderPays: Cents;
  /** What you still owe out of the deductible and co-insurance. */
  youPay: Cents;
  steps: CalculationStep[];
}

/** Classifies a rider by its purchase date, using MOH's cutoff for the new framework. */
export function riderTypeFromPurchaseDate(purchaseDate: string): Exclude<RiderType, 'none'> {
  return purchaseDate >= rules.rider.newRiderPurchasedFrom.value ? 'new' : 'legacy';
}

function cappedCoPayment(base: Cents, rate: number, cap: Cents, capApplies: boolean): Cents {
  const coPayment = applyRate(base, rate);
  return capApplies ? Math.min(coPayment, cap) : coPayment;
}

export function calculateRider(input: RiderInput): RiderResult {
  const { riderType, capApplies, claimable, deductible, coInsurance } = input;
  const share = deductible + coInsurance;

  if (riderType === 'none') {
    return { riderPays: 0, youPay: share, steps: [] };
  }

  const capNote = capApplies
    ? 'capped for a panel or pre-authorised claim'
    : 'no cap without panel or pre-authorisation';

  if (riderType === 'legacy') {
    const rate = rules.rider.legacyCoPaymentRate.value;
    const cap = dollarsToCents(rules.rider.legacyCoPaymentCapPerYear.value);
    const coPayment = Math.min(share, cappedCoPayment(claimable, rate, cap, capApplies));
    return {
      riderPays: share - coPayment,
      youPay: coPayment,
      steps: [
        {
          id: 'rider-co-payment',
          label: 'Your co-payment (legacy rider)',
          amount: coPayment,
          working: `${formatPercent(rate)} × ${formatDollars(claimable)}, ${capNote} at ${formatDollars(cap)}`,
          ruleRefs: ['rider.legacyCoPaymentRate', 'rider.legacyCoPaymentCapPerYear'],
        },
        {
          id: 'rider-payout',
          label: 'Your rider pays',
          amount: share - coPayment,
          working: `Deductible and co-insurance ${formatDollars(share)} − your co-payment ${formatDollars(coPayment)}`,
          ruleRefs: [],
        },
      ],
    };
  }

  const rate = rules.rider.newCoPaymentRate.value;
  const cap = dollarsToCents(rules.rider.newCoPaymentCapPerYear.value);
  const coPayment = Math.min(
    coInsurance,
    cappedCoPayment(claimable - deductible, rate, cap, capApplies),
  );
  return {
    riderPays: coInsurance - coPayment,
    youPay: deductible + coPayment,
    steps: [
      {
        id: 'rider-co-payment',
        label: 'Your co-payment (new rider)',
        amount: coPayment,
        working: `${formatPercent(rate)} × ${formatDollars(claimable - deductible)}, ${capNote} at ${formatDollars(cap)}, on top of the ${formatDollars(deductible)} deductible`,
        ruleRefs: ['rider.newCoPaymentRate', 'rider.newCoPaymentCapPerYear'],
      },
      {
        id: 'rider-payout',
        label: 'Your rider pays',
        amount: coInsurance - coPayment,
        working: `Co-insurance ${formatDollars(coInsurance)} − your co-payment ${formatDollars(coPayment)}; the deductible is not covered`,
        ruleRefs: [],
      },
    ],
  };
}
