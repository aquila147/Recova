import type { Cents } from './money';

/** Dotted path into rules.v1.json, so the UI can show the figure's source. */
export type RuleRef = string;

export interface CalculationStep {
  id: string;
  label: string;
  amount: Cents;
  /** Plain-English working, for example "S$8,500.00 × 16% = S$1,360.00". */
  working: string;
  ruleRefs: readonly RuleRef[];
}

export function formatDollars(amount: Cents): string {
  const sign = amount < 0 ? '-' : '';
  const absolute = Math.abs(amount);
  const dollars = Math.floor(absolute / 100).toLocaleString('en-SG');
  const cents = String(absolute % 100).padStart(2, '0');
  return `${sign}S$${dollars}.${cents}`;
}

/** S$12,340 rounded to the dollar, for ranges and medians where cents add only noise. */
export function formatWholeDollars(amount: Cents): string {
  return formatDollars(Math.round(amount / 100) * 100).replace(/\.00$/, '');
}

export function formatPercent(rate: number): string {
  return `${String(Math.round(rate * 10000) / 100)}%`;
}
