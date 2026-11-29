import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import fixtureFile from '../../../shared/fixtures/waterfall.cases.json';
import { waterfallInputSchema } from './input';
import { dollarsToCents, sumCents } from './money';
import { resolveRuleRef } from './ruleRefs';
import { rules } from './rules';
import { calculateWaterfall } from './waterfall';

const dollars = z.number();
const fixtureSchema = z.strictObject({
  description: z.string(),
  rulesVersion: z.string(),
  cases: z.array(
    z.strictObject({
      name: z.string(),
      source: z.string(),
      input: waterfallInputSchema,
      expected: z.strictObject({
        grossBill: dollars,
        medishieldLife: dollars,
        integratedShieldPlan: dollars,
        rider: dollars,
        medisave: dollars,
        cash: dollars,
        youPayBeforeMedisave: dollars,
        assumptionCount: z.number().int().optional(),
      }),
    }),
  ),
});

const fixtures = fixtureSchema.parse(fixtureFile);

describe('waterfall fixtures', () => {
  it('match the rules version they were worked out against', () => {
    expect(fixtures.rulesVersion).toBe(rules.version);
  });

  it('has at least 15 cases', () => {
    expect(fixtures.cases.length).toBeGreaterThanOrEqual(15);
  });

  describe.each(fixtures.cases)('$name', ({ input, expected }) => {
    const result = calculateWaterfall(input);

    it('splits the bill exactly as expected', () => {
      expect({ grossBill: result.grossBill, ...result.segments }).toEqual({
        grossBill: dollarsToCents(expected.grossBill),
        medishieldLife: dollarsToCents(expected.medishieldLife),
        integratedShieldPlan: dollarsToCents(expected.integratedShieldPlan),
        rider: dollarsToCents(expected.rider),
        medisave: dollarsToCents(expected.medisave),
        cash: dollarsToCents(expected.cash),
      });
      expect(result.youPayBeforeMedisave).toBe(dollarsToCents(expected.youPayBeforeMedisave));
    });

    it('has segments that add up to the bill, none negative', () => {
      const segments = Object.values(result.segments);
      expect(segments.every((amount) => amount >= 0)).toBe(true);
      expect(sumCents(segments)).toBe(result.grossBill);
    });

    it('cites only rules that exist and carry a source', () => {
      const refs = result.steps.flatMap((step) => step.ruleRefs);
      expect(refs.filter((ref) => resolveRuleRef(ref) === null)).toEqual([]);
    });

    if (expected.assumptionCount !== undefined) {
      it('reports each default it had to assume', () => {
        expect(result.assumptions).toHaveLength(expected.assumptionCount ?? 0);
      });
    }
  });
});
