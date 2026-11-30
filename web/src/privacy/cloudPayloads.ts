/**
 * The only shapes allowed to leave the device. Every field is an enum, a number, an MOH code or
 * a short capped string; strict objects reject any extra field, so free document text cannot be
 * sent by design. Phase 6 tasks (T4, T5 fallback, T6, T7) build exactly these payloads.
 */
import { z } from 'zod';
import { RIDER_DESIGNS } from '../calc/input';
import { TOSP_TABLES } from '../calc/tospTables';
import { WARD_TYPES } from '../calc/wards';
import { tospCodeSchema } from '../data/schemas';

const amount = z.number().nonnegative().max(10_000_000);
const shortText = (max: number) => z.string().trim().min(1).max(max);

const anonymousCoverage = z.strictObject({
  wardType: z.enum(WARD_TYPES),
  hasIntegratedShieldPlan: z.boolean(),
  riderDesign: z.enum([...RIDER_DESIGNS, 'none']),
  panelDoctor: z.boolean(),
  preAuthorised: z.boolean(),
});

const waterfallFigures = z.strictObject({
  grossBill: amount,
  medishieldLife: amount,
  integratedShieldPlan: amount,
  rider: amount,
  medisave: amount,
  cash: amount,
});

export const cloudPayloadSchema = z.discriminatedUnion('task', [
  // T4: pick the MOH code for the procedure words, from local search's top 5.
  z.strictObject({
    task: z.literal('match-procedure'),
    procedureWords: shortText(120),
    candidates: z
      .array(
        z.strictObject({
          code: tospCodeSchema,
          description: shortText(250),
          table: z.enum(TOSP_TABLES),
        }),
      )
      .min(1)
      .max(5),
  }),
  // T5 cloud fallback: explain one waterfall line from numbers and rule names only.
  z.strictObject({
    task: z.literal('explain-line'),
    stepId: z.string().regex(/^[a-z][a-z-]{1,59}$/),
    amount,
    ruleRefs: z.array(z.string().regex(/^[a-zA-Z.]{1,80}$/)).max(6),
    coverage: anonymousCoverage,
  }),
  // T6: answer a question about anonymous parameters.
  z.strictObject({
    task: z.literal('answer-question'),
    question: shortText(300),
    tospCode: tospCodeSchema.nullable(),
    coverage: anonymousCoverage,
    figures: waterfallFigures.nullable(),
  }),
  // T7: draft a letter with placeholders; the device fills them in later.
  z.strictObject({
    task: z.literal('draft-letter'),
    letterType: z.enum(['pre-authorisation-request', 'itemised-bill-request', 'claim-query']),
    recipient: z.enum(['insurer', 'hospital']),
    tospCode: tospCodeSchema.nullable(),
    coverage: anonymousCoverage,
    figures: waterfallFigures.nullable(),
  }),
]);

export type CloudPayload = z.infer<typeof cloudPayloadSchema>;
export type CloudTask = CloudPayload['task'];
