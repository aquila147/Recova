import { z } from 'zod';
import { TOSP_TABLES } from './tospTables';
import { WARD_ENTITLEMENTS, WARD_TYPES } from './wards';

const dollars = z.number().nonnegative();
const rate = z.number().min(0).max(1);

export const RIDER_TYPES = ['none', 'legacy', 'new'] as const;
export type RiderType = (typeof RIDER_TYPES)[number];

const integratedShieldPlanSchema = z.strictObject({
  kind: z.literal('integrated-shield-plan'),
  wardEntitlement: z.enum(WARD_ENTITLEMENTS),
  /** From the policy; null falls back to the MediShield Life deductible for the ward. */
  deductible: dollars.nullable(),
  /** From the policy; null falls back to the typical flat rate in the rules file. */
  coInsuranceRate: rate.nullable(),
  /** Share of the bill the plan pays when the ward is above the entitlement. */
  outsideEntitlementProRation: rate.nullable(),
  /** Share of the bill the plan pays for a non-panel doctor without pre-authorisation. */
  nonPanelWithoutPreAuthProRation: rate.nullable(),
  rider: z.enum(RIDER_TYPES),
});

export const waterfallInputSchema = z.strictObject({
  residency: z.enum(['citizen', 'permanent-resident']),
  admission: z.strictObject({
    wardType: z.enum(WARD_TYPES),
    days: z.number().int().min(1),
    tospTable: z.enum(TOSP_TABLES),
    charges: z.strictObject({
      hospital: dollars,
      surgeon: dollars,
      anaesthetist: dollars,
      attendance: dollars,
    }),
  }),
  coverage: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('medishield-life-only') }),
    integratedShieldPlanSchema,
  ]),
  claim: z.strictObject({
    panelDoctor: z.boolean(),
    preAuthorised: z.boolean(),
  }),
  /** Null when unknown: MediSave is then limited only by the withdrawal limits. */
  medisaveBalance: dollars.nullable(),
});

export type WaterfallInput = z.infer<typeof waterfallInputSchema>;
export type IntegratedShieldPlanCoverage = z.infer<typeof integratedShieldPlanSchema>;
