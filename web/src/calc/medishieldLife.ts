/**
 * MediShield Life payout for one admission: pro-rate each charge type, cap at the claim limits,
 * then take off the deductible and the tiered co-insurance.
 */
import type { WaterfallInput } from './input';
import { applyRate, dollarsToCents, sumCents, type Cents } from './money';
import { rules } from './rules';
import { formatDollars, formatPercent, type CalculationStep } from './steps';
import { deductibleClassFor } from './wards';

export interface MedishieldLifeResult {
  claimable: Cents;
  deductible: Cents;
  coInsurance: Cents;
  payout: Cents;
  steps: CalculationStep[];
}

const coInsuranceRules = rules.medishieldLife.coInsurance;

/**
 * Tiered co-insurance on the part of the claimable amount above the deductible. The bands are
 * measured on the whole claimable amount, deductible included, as CPF describes them.
 */
export function medishieldLifeCoInsurance(claimable: Cents, deductible: Cents): Cents {
  const firstUpTo = dollarsToCents(coInsuranceRules.firstBandUpTo.value);
  const secondUpTo = dollarsToCents(coInsuranceRules.secondBandUpTo.value);
  const bands = [
    { from: 0, to: firstUpTo, rate: coInsuranceRules.firstBandRate.value },
    { from: firstUpTo, to: secondUpTo, rate: coInsuranceRules.secondBandRate.value },
    {
      from: secondUpTo,
      to: Number.POSITIVE_INFINITY,
      rate: coInsuranceRules.aboveSecondBandRate.value,
    },
  ];
  return sumCents(
    bands.map((band) => {
      const overlap = Math.min(claimable, band.to) - Math.max(deductible, band.from);
      return overlap > 0 ? applyRate(overlap, band.rate) : 0;
    }),
  );
}

function dailyClaimLimit(days: number): Cents {
  const limits = rules.medishieldLife.claimLimits;
  return (
    dollarsToCents(limits.normalWardPerDay.value) * days +
    dollarsToCents(limits.firstTwoDaysExtraPerDay.value) * Math.min(days, 2)
  );
}

export function calculateMedishieldLife(input: WaterfallInput): MedishieldLifeResult {
  const { wardType, days, tospTable, charges } = input.admission;
  const residentKey = input.residency === 'citizen' ? 'citizen' : 'permanentResident';
  const wardTableKey = `${residentKey}Ward` as const;
  const surgicalTableKey = `${residentKey}Surgical` as const;
  const wardRate = rules.medishieldLife.proRation[wardTableKey].values[wardType];
  const surgicalRate = rules.medishieldLife.proRation[surgicalTableKey].values[wardType];

  const dailyCharges = dollarsToCents(charges.hospital + charges.attendance);
  const surgicalCharges = dollarsToCents(charges.surgeon + charges.anaesthetist);

  const dailyProRated = applyRate(dailyCharges, wardRate);
  const dailyLimit = dailyClaimLimit(days);
  const dailyClaimable = Math.min(dailyProRated, dailyLimit);

  const surgicalProRated = applyRate(surgicalCharges, surgicalRate);
  const surgicalLimit = dollarsToCents(
    rules.medishieldLife.claimLimits.surgicalByTospTable.values[tospTable],
  );
  const surgicalClaimable = Math.min(surgicalProRated, surgicalLimit);

  const policyYearLimit = dollarsToCents(rules.medishieldLife.claimLimits.policyYear.value);
  const claimable = Math.min(dailyClaimable + surgicalClaimable, policyYearLimit);

  const deductibleClass = deductibleClassFor(wardType);
  const deductible = Math.min(
    claimable,
    dollarsToCents(rules.medishieldLife.deductible[deductibleClass].value),
  );
  const coInsurance = medishieldLifeCoInsurance(claimable, deductible);
  const payout = claimable - deductible - coInsurance;

  const steps: CalculationStep[] = [
    {
      id: 'medishield-life-daily-claimable',
      label: 'MediShield Life: ward and treatment charges it counts',
      amount: dailyClaimable,
      working: `${formatDollars(dailyCharges)} × ${formatPercent(wardRate)} = ${formatDollars(dailyProRated)}, capped at ${formatDollars(dailyLimit)} for ${String(days)} day(s)`,
      ruleRefs: [
        `medishieldLife.proRation.${wardTableKey}`,
        'medishieldLife.claimLimits.normalWardPerDay',
        'medishieldLife.claimLimits.firstTwoDaysExtraPerDay',
      ],
    },
    {
      id: 'medishield-life-surgical-claimable',
      label: 'MediShield Life: surgical charges it counts',
      amount: surgicalClaimable,
      working: `${formatDollars(surgicalCharges)} × ${formatPercent(surgicalRate)} = ${formatDollars(surgicalProRated)}, capped at ${formatDollars(surgicalLimit)} for TOSP table ${tospTable}`,
      ruleRefs: [
        `medishieldLife.proRation.${surgicalTableKey}`,
        'medishieldLife.claimLimits.surgicalByTospTable',
      ],
    },
    {
      id: 'medishield-life-deductible',
      label: 'MediShield Life deductible',
      amount: deductible,
      working: `Paid first by you, up to the claimable ${formatDollars(claimable)}`,
      ruleRefs: [
        `medishieldLife.deductible.${deductibleClass}`,
        'medishieldLife.claimLimits.policyYear',
      ],
    },
    {
      id: 'medishield-life-co-insurance',
      label: 'MediShield Life co-insurance',
      amount: coInsurance,
      working: `Tiered ${[coInsuranceRules.firstBandRate, coInsuranceRules.secondBandRate, coInsuranceRules.aboveSecondBandRate].map((band) => formatPercent(band.value)).join(' / ')} on ${formatDollars(claimable - deductible)} above the deductible`,
      ruleRefs: [
        'medishieldLife.coInsurance.firstBandRate',
        'medishieldLife.coInsurance.secondBandRate',
        'medishieldLife.coInsurance.aboveSecondBandRate',
      ],
    },
    {
      id: 'medishield-life-payout',
      label: 'MediShield Life pays',
      amount: payout,
      working: `${formatDollars(claimable)} − ${formatDollars(deductible)} − ${formatDollars(coInsurance)}`,
      ruleRefs: [],
    },
  ];

  return { claimable, deductible, coInsurance, payout, steps };
}
