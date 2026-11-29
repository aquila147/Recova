/**
 * The payment waterfall for one admission, in the order the bill is actually settled:
 * MediShield Life or the Integrated Shield Plan, then the rider, then MediSave, then cash.
 * Every figure is exact integer-cent arithmetic on rules.v1.json; no AI is involved.
 */
import { calculateIntegratedShieldPlan } from './integratedShieldPlan';
import type { WaterfallInput } from './input';
import { calculateMedisave } from './medisave';
import { calculateMedishieldLife } from './medishieldLife';
import { dollarsToCents, sumCents, type Cents } from './money';
import { calculateRider } from './rider';
import { formatDollars, type CalculationStep } from './steps';

export interface WaterfallSegments {
  medishieldLife: Cents;
  integratedShieldPlan: Cents;
  rider: Cents;
  medisave: Cents;
  cash: Cents;
}

export interface WaterfallResult {
  grossBill: Cents;
  /** Always sums to grossBill. */
  segments: WaterfallSegments;
  /** Your share after insurance and rider, before MediSave. */
  youPayBeforeMedisave: Cents;
  steps: CalculationStep[];
  /** Plain-English notes on any gap filled with a default instead of a policy value. */
  assumptions: string[];
}

interface InsuranceOutcome {
  medishieldLife: Cents;
  integratedShieldPlan: Cents;
  rider: Cents;
  steps: CalculationStep[];
  assumptions: string[];
}

function settleInsurance(input: WaterfallInput, grossBill: Cents): InsuranceOutcome {
  const medishieldLife = calculateMedishieldLife(input);

  if (input.coverage.kind === 'medishield-life-only') {
    return {
      medishieldLife: medishieldLife.payout,
      integratedShieldPlan: 0,
      rider: 0,
      steps: medishieldLife.steps,
      assumptions: [],
    };
  }

  const plan = calculateIntegratedShieldPlan(input, input.coverage, grossBill);
  const assumptions = [...plan.assumptions];
  // An Integrated Shield Plan includes MediShield Life, so it never pays less than MediShield Life alone.
  const insurerPays = Math.max(plan.payout, medishieldLife.payout);
  if (medishieldLife.payout > plan.payout) {
    assumptions.push(
      'MediShield Life alone pays more than your plan’s terms here, so its payout was used.',
    );
  }

  const rider = calculateRider({
    rider: input.coverage.rider,
    capApplies: input.claim.panelDoctor || input.claim.preAuthorised,
    claimable: plan.claimable,
    deductible: plan.deductible,
    coInsurance: plan.coInsurance,
  });
  const riderPays = Math.min(rider.riderPays, grossBill - insurerPays);

  return {
    medishieldLife: medishieldLife.payout,
    integratedShieldPlan: insurerPays - medishieldLife.payout,
    rider: riderPays,
    steps: [...medishieldLife.steps, ...plan.steps, ...rider.steps],
    assumptions: [...assumptions, ...rider.assumptions],
  };
}

export function calculateWaterfall(input: WaterfallInput): WaterfallResult {
  const { charges } = input.admission;
  const grossBill = sumCents(
    [charges.hospital, charges.surgeon, charges.anaesthetist, charges.attendance].map(
      dollarsToCents,
    ),
  );

  const insurance = settleInsurance(input, grossBill);
  const youPayBeforeMedisave =
    grossBill - insurance.medishieldLife - insurance.integratedShieldPlan - insurance.rider;
  const medisave = calculateMedisave(input, youPayBeforeMedisave);
  const cash = youPayBeforeMedisave - medisave.medisavePays;

  const steps: CalculationStep[] = [
    {
      id: 'gross-bill',
      label: 'Total bill',
      amount: grossBill,
      working: `Hospital ${formatDollars(dollarsToCents(charges.hospital))} + surgeon ${formatDollars(dollarsToCents(charges.surgeon))} + anaesthetist ${formatDollars(dollarsToCents(charges.anaesthetist))} + attendance ${formatDollars(dollarsToCents(charges.attendance))}`,
      ruleRefs: [],
    },
    ...insurance.steps,
    {
      id: 'you-pay-before-medisave',
      label: 'Your share after insurance',
      amount: youPayBeforeMedisave,
      working: `${formatDollars(grossBill)} − insurance ${formatDollars(insurance.medishieldLife + insurance.integratedShieldPlan)} − rider ${formatDollars(insurance.rider)}`,
      ruleRefs: [],
    },
    medisave.step,
    {
      id: 'cash',
      label: 'You pay in cash',
      amount: cash,
      working: `${formatDollars(youPayBeforeMedisave)} − MediSave ${formatDollars(medisave.medisavePays)}`,
      ruleRefs: [],
    },
  ];

  return {
    grossBill,
    segments: {
      medishieldLife: insurance.medishieldLife,
      integratedShieldPlan: insurance.integratedShieldPlan,
      rider: insurance.rider,
      medisave: medisave.medisavePays,
      cash,
    },
    youPayBeforeMedisave,
    steps,
    assumptions: insurance.assumptions,
  };
}
