import { rules } from './rules';
import type { RuleRef } from './steps';

export interface RuleProvenance {
  source: string;
  additionalSources?: string[] | undefined;
  verifiedOn: string;
  note?: string | undefined;
}

function isProvenance(value: unknown): value is RuleProvenance {
  return typeof value === 'object' && value !== null && 'source' in value && 'verifiedOn' in value;
}

/** Finds the sourced figure a step cites, or null if the path does not exist. */
export function resolveRuleRef(ref: RuleRef): RuleProvenance | null {
  let node: unknown = rules;
  for (const key of ref.split('.')) {
    if (typeof node !== 'object' || node === null || !(key in node)) {
      return null;
    }
    node = (node as Record<string, unknown>)[key];
  }
  return isProvenance(node) ? node : null;
}
