/**
 * Lenient readers for what a model or a pattern returns ("$16,200.00", "10%", "15 Dec 2025").
 * Each returns the normalised value, null for "not stated", or undefined when the value is
 * unreadable (shown to the user as "couldn't read this").
 */
import type { FieldSpec, FieldValue } from './fields';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function isBlank(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value !== 'string') return false;
  return /^\s*(?:|null|none|nil|n\/?a|-|not stated|not found|unknown)\s*$/i.test(value);
}

function toNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string') return undefined;
  const cleaned = value.replace(/S\$|SGD|\$|,|\s/gi, '');
  if (!/^-?\d+(?:\.\d+)?%?$/.test(cleaned)) return undefined;
  return Number(cleaned.replace('%', ''));
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function validDate(year: number, month: number, day: number): string | undefined {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return undefined;
  }
  return `${String(year)}-${pad(month)}-${pad(day)}`;
}

/** Reads ISO, "15 Dec 2025", "December 15, 2025" and day-first "15/12/2025" dates. */
export function parseDate(value: string): string | undefined {
  const text = value.trim().toLowerCase();
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (match) return validDate(Number(match[1]), Number(match[2]), Number(match[3]));
  match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  if (match) return validDate(Number(match[3]), Number(match[2]), Number(match[1]));
  match = /^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})$/.exec(text);
  if (match?.[2] !== undefined) {
    return validDate(Number(match[3]), MONTHS.indexOf(match[2]) + 1, Number(match[1]));
  }
  match = /^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(text);
  if (match?.[1] !== undefined) {
    return validDate(Number(match[3]), MONTHS.indexOf(match[1]) + 1, Number(match[2]));
  }
  return undefined;
}

export function readFieldValue(spec: FieldSpec, raw: unknown): FieldValue | undefined {
  if (isBlank(raw)) return null;
  switch (spec.kind) {
    case 'money': {
      const amount = toNumber(raw);
      return amount !== undefined && amount >= 0 ? Math.round(amount * 100) / 100 : undefined;
    }
    case 'rate': {
      const rate = toNumber(raw);
      if (rate === undefined || rate < 0) return undefined;
      // "10" or "10%" mean 10%; a fraction above 1 is not a rate.
      const fraction =
        rate > 1 || (typeof raw === 'string' && raw.includes('%')) ? rate / 100 : rate;
      return fraction <= 1 ? Math.round(fraction * 10000) / 10000 : undefined;
    }
    case 'integer': {
      const count = typeof raw === 'string' ? toNumber(/\d+/.exec(raw)?.[0] ?? '') : toNumber(raw);
      return count !== undefined && Number.isInteger(count) && count >= 0 && count < 366
        ? count
        : undefined;
    }
    case 'date':
      return typeof raw === 'string' ? parseDate(raw) : undefined;
    case 'boolean':
      if (typeof raw === 'boolean') return raw;
      if (typeof raw !== 'string') return undefined;
      if (/^(?:true|yes|y)$/i.test(raw.trim())) return true;
      if (/^(?:false|no|n)$/i.test(raw.trim())) return false;
      return undefined;
    case 'enum': {
      if (typeof raw !== 'string') return undefined;
      const wanted = raw.trim().toLowerCase();
      return spec.options?.find((option) => option === wanted);
    }
    case 'tosp':
      return typeof raw === 'string' && /^S[A-Z]\d{3}[A-Z]$/i.test(raw.trim())
        ? raw.trim().toUpperCase()
        : undefined;
    case 'text':
      return typeof raw === 'string' && raw.trim().length <= 150
        ? raw.trim().replace(/\s+/g, ' ')
        : undefined;
  }
}
