/**
 * "Null, never a guess": a number, rate, date or code the model returns is kept only if it can
 * be found in the document text. Small models sometimes fill gaps with plausible numbers; this
 * catches them. Enums, yes/no answers and names cannot be checked this way and are left to the
 * user to confirm.
 */
import type { FieldSpec, FieldValue } from './fields';

const MONTH_NAMES = [
  ['jan', 'january'],
  ['feb', 'february'],
  ['mar', 'march'],
  ['apr', 'april'],
  ['may', 'may'],
  ['jun', 'june'],
  ['jul', 'july'],
  ['aug', 'august'],
  ['sep', 'september'],
  ['oct', 'october'],
  ['nov', 'november'],
  ['dec', 'december'],
] as const;

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function moneyForms(amount: number): string[] {
  const whole = Math.trunc(amount);
  const cents = Math.round((amount - whole) * 100);
  const grouped = whole.toLocaleString('en-SG');
  const centsPart = `.${String(cents).padStart(2, '0')}`;
  return cents === 0
    ? [grouped, String(whole)]
    : [`${grouped}${centsPart}`, `${String(whole)}${centsPart}`];
}

function dateForms(iso: string): string[] {
  const [year = '', month = '', day = ''] = iso.split('-');
  const names = MONTH_NAMES[Number(month) - 1] ?? [];
  const days = [day, String(Number(day))];
  const months = [month, String(Number(month))];
  return [
    iso,
    ...days.flatMap((d) =>
      months.flatMap((m) => [`${d}/${m}/${year}`, `${d}-${m}-${year}`, `${d}.${m}.${year}`]),
    ),
    ...days.flatMap((d) =>
      names.flatMap((name) => [
        `${d} ${name} ${year}`,
        `${d} ${name}, ${year}`,
        `${name} ${d}, ${year}`,
      ]),
    ),
  ];
}

export function isGrounded(spec: FieldSpec, value: FieldValue, documentText: string): boolean {
  if (value === null) return true;
  const text = documentText.toLowerCase();
  switch (spec.kind) {
    case 'money':
      return (
        typeof value === 'number' &&
        moneyForms(value).some((form) =>
          new RegExp(`(?<![\\d.,])${escape(form)}(?![\\d]|,\\d)`).test(text),
        )
      );
    case 'rate': {
      if (typeof value !== 'number') return false;
      const percent = String(Math.round(value * 10000) / 100);
      return new RegExp(`(?<![\\d.])${escape(percent)}\\s?(?:%|per\\s?cent)`).test(text);
    }
    case 'integer':
      if (typeof value !== 'number') return false;
      // Day surgery is a one-day stay even when the quote never writes "1 day".
      if (value === 1 && /\bday\s+surgery\b/.test(text)) return true;
      return new RegExp(`(?<![\\d.])${String(value)}\\s*(?:day|night)`).test(text);
    case 'date':
      return (
        typeof value === 'string' &&
        dateForms(value).some((form) => text.includes(form.toLowerCase()))
      );
    case 'tosp':
      return typeof value === 'string' && text.includes(value.toLowerCase());
    case 'text':
    case 'enum':
    case 'boolean':
      return true;
  }
}
