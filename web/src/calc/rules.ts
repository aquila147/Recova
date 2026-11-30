/**
 * Loads shared/rules/rules.v1.json and validates it, so every rate the calculator uses is
 * typed and carries its source. A malformed rules file fails at startup, not mid-calculation.
 */
import { z } from 'zod';
import rawRules from '../../../shared/rules/rules.v1.json';
import { TOSP_TABLES } from './tospTables';
import { WARD_TYPES } from './wards';

const provenance = {
  source: z.url(),
  additionalSources: z.array(z.url()).optional(),
  // Every figure must have been checked against its source; an unchecked one fails to load.
  verifiedOn: z.iso.date(),
  note: z.string().optional(),
};

const moneyFigure = z.strictObject({
  value: z.number().nonnegative(),
  unit: z.literal('SGD'),
  ...provenance,
});
const rateFigure = z.strictObject({
  value: z.number().min(0).max(1),
  unit: z.literal('fraction'),
  ...provenance,
});
const dateFigure = z.strictObject({ value: z.iso.date(), unit: z.literal('date'), ...provenance });
const wardRateTable = z.strictObject({
  values: z.record(z.enum(WARD_TYPES), z.number().min(0).max(1)),
  unit: z.literal('fraction'),
  ...provenance,
});
const tospMoneyTable = z.strictObject({
  values: z.record(z.enum(TOSP_TABLES), z.number().nonnegative()),
  unit: z.literal('SGD'),
  ...provenance,
});

export const rulesSchema = z.strictObject({
  version: z.string(),
  currency: z.literal('SGD'),
  medishieldLife: z.strictObject({
    deductible: z.strictObject({
      classC: moneyFigure,
      classB: moneyFigure,
      classA: moneyFigure,
      daySurgery: moneyFigure,
    }),
    coInsurance: z.strictObject({
      firstBandRate: rateFigure,
      firstBandUpTo: moneyFigure,
      secondBandRate: rateFigure,
      secondBandUpTo: moneyFigure,
      aboveSecondBandRate: rateFigure,
    }),
    proRation: z.strictObject({
      citizenWard: wardRateTable,
      citizenSurgical: wardRateTable,
      permanentResidentWard: wardRateTable,
      permanentResidentSurgical: wardRateTable,
    }),
    claimLimits: z.strictObject({
      normalWardPerDay: moneyFigure,
      firstTwoDaysExtraPerDay: moneyFigure,
      policyYear: moneyFigure,
      surgicalByTospTable: tospMoneyTable,
    }),
  }),
  integratedShieldPlan: z.strictObject({
    defaultCoInsuranceRate: rateFigure,
  }),
  rider: z.strictObject({
    newRiderSoldFrom: dateFigure,
    newCoPaymentRate: rateFigure,
    newCoPaymentCapPerYear: moneyFigure,
    legacyCoPaymentRate: rateFigure,
    legacyCoPaymentCapPerYear: moneyFigure,
  }),
  gst: z.strictObject({
    rate: rateFigure,
  }),
  medisave: z.strictObject({
    inpatientFirstTwoDaysPerDay: moneyFigure,
    inpatientAfterTwoDaysPerDay: moneyFigure,
    daySurgeryPerDay: moneyFigure,
    surgicalByTospTable: tospMoneyTable,
  }),
});

export type Rules = z.infer<typeof rulesSchema>;

export const rules: Rules = rulesSchema.parse(rawRules);
