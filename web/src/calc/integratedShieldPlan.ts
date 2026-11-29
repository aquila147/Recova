/**
 * Integrated Shield Plan payout: the bill "as charged", pro-rated only where the policy says so,
 * less the plan deductible and a flat co-insurance. Policy values win; rules fill the gaps.
 */
import type { IntegratedShieldPlanCoverage, WaterfallInput } from './input';
import { applyRate, dollarsToCents, type Cents } from './money';
import { rules } from './rules';
import { formatDollars, formatPercent, type CalculationStep, type RuleRef } from './steps';
import { deductibleClassFor, exceedsEntitlement } from './wards';

export interface IntegratedShieldPlanResult {
  claimable: Cents;
  deductible: Cents;
  coInsurance: Cents;
  payout: Cents;
  steps: CalculationStep[];
  assumptions: string[];
}

interface ProRation {
  factor: number;
  reasons: string[];
  assumptions: string[];
}

function planProRation(input: WaterfallInput, plan: IntegratedShieldPlanCoverage): ProRation {
  const result: ProRation = { factor: 1, reasons: [], assumptions: [] };

  if (exceedsEntitlement(input.admission.wardType, plan.wardEntitlement)) {
    if (plan.outsideEntitlementProRation === null) {
      result.assumptions.push(
        'Your ward is above your plan’s entitlement, but no pro-ration factor was found in your policy, so none was applied. Your plan may pay less.',
      );
    } else {
      result.factor *= plan.outsideEntitlementProRation;
      result.reasons.push(
        `${formatPercent(plan.outsideEntitlementProRation)} for a ward above your entitlement`,
      );
    }
  }

  const { panelDoctor, preAuthorised } = input.claim;
  if (!panelDoctor && !preAuthorised && plan.nonPanelWithoutPreAuthProRation !== null) {
    result.factor *= plan.nonPanelWithoutPreAuthProRation;
    result.reasons.push(
      `${formatPercent(plan.nonPanelWithoutPreAuthProRation)} for a non-panel doctor without pre-authorisation`,
    );
  }

  return result;
}

export function calculateIntegratedShieldPlan(
  input: WaterfallInput,
  plan: IntegratedShieldPlanCoverage,
  grossBill: Cents,
): IntegratedShieldPlanResult {
  const assumptions: string[] = [];
  const proRation = planProRation(input, plan);
  assumptions.push(...proRation.assumptions);
  const claimable = applyRate(grossBill, proRation.factor);

  const deductibleClass = deductibleClassFor(input.admission.wardType);
  const deductibleRefs: RuleRef[] = [];
  let deductibleDollars = plan.deductible;
  if (deductibleDollars === null) {
    deductibleDollars = rules.medishieldLife.deductible[deductibleClass].value;
    deductibleRefs.push(`medishieldLife.deductible.${deductibleClass}`);
    assumptions.push(
      'Your policy deductible was not found, so the MediShield Life deductible for this ward was used.',
    );
  }
  const deductible = Math.min(claimable, dollarsToCents(deductibleDollars));

  const coInsuranceRefs: RuleRef[] = [];
  let coInsuranceRate = plan.coInsuranceRate;
  if (coInsuranceRate === null) {
    coInsuranceRate = rules.integratedShieldPlan.defaultCoInsuranceRate.value;
    coInsuranceRefs.push('integratedShieldPlan.defaultCoInsuranceRate');
    assumptions.push(
      `Your policy co-insurance was not found, so the typical ${formatPercent(coInsuranceRate)} was used.`,
    );
  }
  const coInsurance = applyRate(claimable - deductible, coInsuranceRate);
  const payout = claimable - deductible - coInsurance;

  const steps: CalculationStep[] = [
    {
      id: 'ip-claimable',
      label: 'Integrated Shield Plan: amount it counts',
      amount: claimable,
      working:
        proRation.reasons.length === 0
          ? `The bill as charged, ${formatDollars(grossBill)}`
          : `${formatDollars(grossBill)} × ${proRation.reasons.join(' × ')}`,
      ruleRefs: [],
    },
    {
      id: 'ip-deductible',
      label: 'Plan deductible',
      amount: deductible,
      working: `Paid first, ${formatDollars(dollarsToCents(deductibleDollars))} a year`,
      ruleRefs: deductibleRefs,
    },
    {
      id: 'ip-co-insurance',
      label: 'Plan co-insurance',
      amount: coInsurance,
      working: `${formatPercent(coInsuranceRate)} × ${formatDollars(claimable - deductible)}`,
      ruleRefs: coInsuranceRefs,
    },
    {
      id: 'ip-payout',
      label: 'Your plan pays (including MediShield Life)',
      amount: payout,
      working: `${formatDollars(claimable)} − ${formatDollars(deductible)} − ${formatDollars(coInsurance)}`,
      ruleRefs: [],
    },
  ];

  return { claimable, deductible, coInsurance, payout, steps, assumptions };
}
