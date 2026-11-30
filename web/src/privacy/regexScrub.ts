/**
 * First line of the privacy layer: deterministic patterns for personal data in Singapore
 * documents. Each match is swapped for a placeholder such as [NRIC_1]; the originals stay in a
 * local vault (never sent anywhere) so a letter can be filled in on the device later (T7).
 *
 * Labelled fields ("Name:", "Address:", "Diagnosis:") are caught here too. Unlabelled names and
 * diagnoses need the on-device model (T1, see onDeviceScrub.ts).
 */

export const PERSONAL_DATA_KINDS = [
  'name',
  'address',
  'dateOfBirth',
  'diagnosis',
  'policyNumber',
  'email',
  'nric',
  'phone',
  'postcode',
] as const;
export type PersonalDataKind = (typeof PERSONAL_DATA_KINDS)[number];

export interface PersonalDataFinding {
  kind: PersonalDataKind;
  placeholder: string;
  original: string;
}

/** Placeholder → original value. Lives only in memory on this device. */
export type PersonalVault = ReadonlyMap<string, PersonalDataFinding>;

export interface ScrubResult {
  text: string;
  findings: PersonalDataFinding[];
  vault: PersonalVault;
}

const PLACEHOLDER_NAMES: Record<PersonalDataKind, string> = {
  name: 'NAME',
  address: 'ADDRESS',
  dateOfBirth: 'DOB',
  diagnosis: 'DIAGNOSIS',
  policyNumber: 'POLICY_NO',
  email: 'EMAIL',
  nric: 'NRIC',
  phone: 'PHONE',
  postcode: 'POSTCODE',
};

const PLACEHOLDER_SOURCE = String.raw`\[(?:NAME|ADDRESS|DOB|DIAGNOSIS|POLICY_NO|EMAIL|NRIC|PHONE|POSTCODE)_\d+\]`;
/** Matches any placeholder this module produces, e.g. [NRIC_1]. */
export const PLACEHOLDER_PATTERN = new RegExp(PLACEHOLDER_SOURCE, 'g');
const CONTAINS_PLACEHOLDER = new RegExp(PLACEHOLDER_SOURCE);

interface Rule {
  kind: PersonalDataKind;
  pattern: RegExp;
  /** Capture group holding the personal value; 0 means the whole match. */
  group: number;
}

const LABEL_END = String.raw`\s*(?:[:\-–]|\bis\b)\s*`;

function labelled(labels: string): RegExp {
  return new RegExp(String.raw`^([^\S\r\n]*(?:${labels})${LABEL_END})([^\r\n]*\S)`, 'gim');
}

// Order matters: labelled lines first (they swallow whole values), then specific patterns
// before broad ones (an NRIC before a generic policy number).
const RULES: readonly Rule[] = [
  {
    kind: 'name',
    pattern: labelled(
      String.raw`(?:full\s+)?name(?:\s+of\s+(?:insured|patient|life\s+assured))?|insured(?:\s+person)?|life\s+assured|policy\s*holder|proposer|patient(?:\s+name)?`,
    ),
    group: 2,
  },
  {
    kind: 'address',
    pattern: labelled(String.raw`(?:mailing\s+|residential\s+|home\s+|correspondence\s+)?address`),
    group: 2,
  },
  {
    kind: 'dateOfBirth',
    pattern: labelled(String.raw`date\s+of\s+birth|d\.?o\.?b\.?|birth\s+date`),
    group: 2,
  },
  {
    kind: 'diagnosis',
    pattern: labelled(
      String.raw`diagnosis|(?:pre-?existing\s+)?(?:medical\s+)?condition|indication|clinical\s+history|reason\s+for\s+admission`,
    ),
    group: 2,
  },
  {
    kind: 'policyNumber',
    pattern:
      /\b((?:policy|certificate|member(?:ship)?|contract|plan|claim|account)\s*(?:no\.?|number|#|id)\s*[:.]?\s*)([A-Z0-9][A-Z0-9-]{4,})/gi,
    group: 2,
  },
  { kind: 'email', pattern: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, group: 0 },
  // NRIC/FIN, including spaced ("S 1234567 D") and partly masked ("SXXXX567D") forms.
  {
    kind: 'nric',
    pattern: /\b[STFGM]\s?(?:\d{7}|[X*•]{3,5}\d{2,4})\s?[A-Z]\b/gi,
    group: 0,
  },
  { kind: 'phone', pattern: /(?:\+65[\s-]?)?\b[3689]\d{3}[\s-]?\d{4}\b/g, group: 0 },
  // Six digits that are not money: no $ or SGD before, no decimals or thousands separator.
  {
    kind: 'postcode',
    pattern: /(?<![\d$.,])(?<!SGD\s?)(?<!S\$\s?)\b\d{6}\b(?![.,]\d)/gi,
    group: 0,
  },
  // Unlabelled policy-style identifiers: letters then 6+ digits, e.g. "PL20481937".
  { kind: 'policyNumber', pattern: /\b[A-Z]{1,4}-?\d{6,12}\b(?![A-Z])/g, group: 0 },
];

export class VaultBuilder {
  private readonly byOriginal = new Map<string, PersonalDataFinding>();
  private readonly counts = new Map<PersonalDataKind, number>();
  /** Everything hidden so far, including findings carried over from earlier documents. */
  readonly findings: PersonalDataFinding[] = [];

  constructor(existing: PersonalVault = new Map()) {
    for (const finding of existing.values()) {
      this.byOriginal.set(this.key(finding.kind, finding.original), finding);
      this.counts.set(finding.kind, (this.counts.get(finding.kind) ?? 0) + 1);
      this.findings.push(finding);
    }
  }

  /** Same person, same placeholder: "+65 9123 4567" and "9123 4567" are one number. */
  private key(kind: PersonalDataKind, original: string): string {
    let normalised = original.trim().toLowerCase();
    if (kind === 'phone' || kind === 'nric' || kind === 'postcode') {
      normalised = normalised.replace(/[\s-]/g, '');
    }
    if (kind === 'phone') {
      normalised = normalised.replace(/^\+65/, '');
    }
    return `${kind}:${normalised}`;
  }

  /** Returns the placeholder for a value, reusing it when the same value appears again. */
  placeholderFor(kind: PersonalDataKind, original: string): string {
    const key = this.key(kind, original);
    const known = this.byOriginal.get(key);
    if (known !== undefined) return known.placeholder;
    const count = (this.counts.get(kind) ?? 0) + 1;
    this.counts.set(kind, count);
    const finding = {
      kind,
      placeholder: `[${PLACEHOLDER_NAMES[kind]}_${String(count)}]`,
      original: original.trim(),
    };
    this.byOriginal.set(key, finding);
    this.findings.push(finding);
    return finding.placeholder;
  }

  vault(): PersonalVault {
    return new Map([...this.byOriginal.values()].map((finding) => [finding.placeholder, finding]));
  }
}

function applyRule(text: string, rule: Rule, builder: VaultBuilder): string {
  return text.replace(rule.pattern, (match: string, ...groups: unknown[]) => {
    const value = rule.group === 0 ? match : groups[rule.group - 1];
    if (typeof value !== 'string' || value.trim() === '' || CONTAINS_PLACEHOLDER.test(value)) {
      return match;
    }
    const placeholder = builder.placeholderFor(rule.kind, value);
    if (rule.group === 0) return placeholder;
    const prefix = groups[0];
    return `${typeof prefix === 'string' ? prefix : ''}${placeholder}`;
  });
}

/** MOH procedure codes (e.g. SB701K) are public and needed for matching; never scrub them. */
export const TOSP_CODE_PATTERN = /\bS[A-Z]\d{3}[A-Z]\b/g;

export function containsTospCode(text: string): boolean {
  return new RegExp(TOSP_CODE_PATTERN.source).test(text);
}

export function regexScrub(text: string, existing?: PersonalVault): ScrubResult {
  const builder = new VaultBuilder(existing);
  // Shield TOSP codes behind tokens no rule can match, then put them back afterwards.
  const codes: string[] = [];
  let scrubbed = text.replace(TOSP_CODE_PATTERN, (code) => {
    codes.push(code);
    return `⁣${String(codes.length - 1)}⁣`;
  });
  for (const rule of RULES) {
    scrubbed = applyRule(scrubbed, rule, builder);
  }
  scrubbed = scrubbed.replace(/⁣(\d+)⁣/g, (_token, index: string) => codes[Number(index)] ?? '');
  return { text: scrubbed, findings: builder.findings, vault: builder.vault() };
}

/** Lists personal data a string still contains, without changing it. Used by the gate. */
export function detectPersonalData(text: string): PersonalDataKind[] {
  return regexScrub(text).findings.map((finding) => finding.kind);
}
