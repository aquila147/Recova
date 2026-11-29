/**
 * MediSave withdrawal for one admission: the daily hospital limit for the stay plus the surgical
 * limit for the procedure's TOSP table, and never more than the balance when it is known.
 */
import type { WaterfallInput } from './input';
import { dollarsToCents, type Cents } from './money';
import { rules } from './rules';
import { formatDollars, type CalculationStep, type RuleRef } from './steps';
import { isDaySurgery } from './wards';

export interface MedisaveResult {
  medisavePays: Cents;
  limit: Cents;
  step: CalculationStep;
}

function hospitalLimit(input: WaterfallInput): { limit: Cents; refs: RuleRef[] } {
  const { wardType, days } = input.admission;
  if (isDaySurgery(wardType)) {
    return {
      limit: dollarsToCents(rules.medisave.daySurgeryPerDay.value) * days,
      refs: ['medisave.daySurgeryPerDay'],
    };
  }
  return {
    limit:
      dollarsToCents(rules.medisave.inpatientFirstTwoDaysPerDay.value) * Math.min(days, 2) +
      dollarsToCents(rules.medisave.inpatientAfterTwoDaysPerDay.value) * Math.max(days - 2, 0),
    refs: ['medisave.inpatientFirstTwoDaysPerDay', 'medisave.inpatientAfterTwoDaysPerDay'],
  };
}

export function calculateMedisave(input: WaterfallInput, amountOwed: Cents): MedisaveResult {
  const hospital = hospitalLimit(input);
  const surgicalLimit = dollarsToCents(
    rules.medisave.surgicalByTospTable.values[input.admission.tospTable],
  );
  const limit = hospital.limit + surgicalLimit;
  const balance =
    input.medisaveBalance === null
      ? Number.POSITIVE_INFINITY
      : dollarsToCents(input.medisaveBalance);
  const medisavePays = Math.min(amountOwed, limit, balance);

  const balanceNote =
    input.medisaveBalance === null ? '' : `, and your balance of ${formatDollars(balance)}`;
  return {
    medisavePays,
    limit,
    step: {
      id: 'medisave',
      label: 'MediSave pays',
      amount: medisavePays,
      working: `Up to the limit of ${formatDollars(hospital.limit)} (hospital) + ${formatDollars(surgicalLimit)} (surgery, table ${input.admission.tospTable})${balanceNote}`,
      ruleRefs: [...hospital.refs, 'medisave.surgicalByTospTable'],
    },
  };
}
