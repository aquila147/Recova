/**
 * Rider share of the plan deductible and co-insurance.
 *
 * Legacy (existing-design) riders cover the deductible and co-insurance; you pay a co-payment on
 * the claimable bill. New-design riders never cover the deductible; you pay it plus a co-payment
 * on the rest. The yearly co-payment cap applies to panel or pre-authorised claims.
 */
import type { RiderDesign, RiderDetails } from './input';
import { applyRate, dollarsToCents, type Cents } from './money';
import { rules } from './rules';
import { formatDollars, formatPercent, type CalculationStep } from './steps';

export interface RiderInput {
  /** Null when the person has no rider. */
  rider: RiderDetails | null;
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
  assumptions: string[];
}

export interface ResolvedRiderDesign {
  design: RiderDesign;
  /** Plain-English reason, shown in the working. */
  basis: string;
  assumed: boolean;
}

const DESIGN_NAMES: Record<RiderDesign, string> = {
  legacy: 'existing-design (legacy) rider',
  new: 'new-design rider',
};

/** New-design riders are sold from MOH's cutoff date; anything bought earlier is legacy. */
export function riderDesignFromPurchaseDate(purchasedOn: string): RiderDesign {
  return purchasedOn >= rules.rider.newRiderSoldFrom.value ? 'new' : 'legacy';
}

export function resolveRiderDesign(rider: RiderDetails): ResolvedRiderDesign {
  if (rider.riderDesign !== null) {
    return {
      design: rider.riderDesign,
      basis: `You said this is a ${DESIGN_NAMES[rider.riderDesign]}`,
      assumed: false,
    };
  }
  const cutoff = rules.rider.newRiderSoldFrom.value;
  if (rider.purchasedOn !== null) {
    const design = riderDesignFromPurchaseDate(rider.purchasedOn);
    const relation = design === 'new' ? 'on or after' : 'before';
    return {
      design,
      basis: `Bought on ${rider.purchasedOn}, ${relation} ${cutoff}, so a ${DESIGN_NAMES[design]}`,
      assumed: false,
    };
  }
  return {
    design: 'legacy',
    basis: `Treated as a ${DESIGN_NAMES.legacy}`,
    assumed: true,
  };
}

function cappedCoPayment(base: Cents, rate: number, cap: Cents, capApplies: boolean): Cents {
  const coPayment = applyRate(base, rate);
  return capApplies ? Math.min(coPayment, cap) : coPayment;
}

export function calculateRider(input: RiderInput): RiderResult {
  const { rider, capApplies, claimable, deductible, coInsurance } = input;
  const share = deductible + coInsurance;

  if (rider === null) {
    return { riderPays: 0, youPay: share, steps: [], assumptions: [] };
  }

  const resolved = resolveRiderDesign(rider);
  const assumptions = resolved.assumed
    ? [
        `Your rider's purchase date and design were not found, so it was treated as an existing-design rider; new-design riders are only sold from ${rules.rider.newRiderSoldFrom.value}.`,
      ]
    : [];
  const capNote = capApplies
    ? 'capped for a panel or pre-authorised claim'
    : 'no cap without panel or pre-authorisation';

  if (resolved.design === 'legacy') {
    const rate = rules.rider.legacyCoPaymentRate.value;
    const cap = dollarsToCents(rules.rider.legacyCoPaymentCapPerYear.value);
    const coPayment = Math.min(share, cappedCoPayment(claimable, rate, cap, capApplies));
    return {
      riderPays: share - coPayment,
      youPay: coPayment,
      assumptions,
      steps: [
        {
          id: 'rider-co-payment',
          label: 'Your co-payment (existing-design rider)',
          amount: coPayment,
          working: `${resolved.basis}. ${formatPercent(rate)} × ${formatDollars(claimable)}, ${capNote} at ${formatDollars(cap)}`,
          ruleRefs: [
            'rider.newRiderSoldFrom',
            'rider.legacyCoPaymentRate',
            'rider.legacyCoPaymentCapPerYear',
          ],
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
    assumptions,
    steps: [
      {
        id: 'rider-co-payment',
        label: 'Your co-payment (new-design rider)',
        amount: coPayment,
        working: `${resolved.basis}. ${formatPercent(rate)} × ${formatDollars(claimable - deductible)}, ${capNote} at ${formatDollars(cap)}, on top of the ${formatDollars(deductible)} deductible`,
        ruleRefs: [
          'rider.newRiderSoldFrom',
          'rider.newCoPaymentRate',
          'rider.newCoPaymentCapPerYear',
        ],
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
