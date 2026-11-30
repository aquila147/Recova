/**
 * Pattern-based reading of labelled lines ("Deductible: $3,500"). It pre-fills the manual-entry
 * form when there is no on-device model, and backs the model up when it returns null for a
 * field that is plainly labelled. Runs on scrubbed text; it never sees personal data.
 */
import type { PolicyFieldKey, QuoteFieldKey } from './fields';

type RawValues<Key extends string> = Partial<Record<Key, unknown>>;

const MONEY = String.raw`(?:S\$|SGD|\$)\s?([\d,]+(?:\.\d{1,2})?)`;
const DATE = String.raw`(\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|\d{1,2}\s+[A-Za-z]{3,9}\.?,?\s+\d{4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})`;

/** The first labelled line matching one of the labels, with the rest of the line. */
function labelledLine(text: string, labels: string): string | undefined {
  // (?![A-Za-z]) rather than \b: a label may end in ":", where \b never matches before a space.
  return new RegExp(String.raw`^[^\S\r\n]*(?:${labels})(?![A-Za-z])[^\r\n]*$`, 'im').exec(
    text,
  )?.[0];
}

function moneyOn(line: string | undefined): string | undefined {
  return line === undefined ? undefined : new RegExp(MONEY, 'i').exec(line)?.[1];
}

function percentOn(line: string | undefined): string | undefined {
  const match =
    line === undefined ? undefined : /(\d{1,3}(?:\.\d+)?)\s?(?:%|per\s?cent)/i.exec(line);
  return match?.[1] === undefined ? undefined : `${match[1]}%`;
}

function afterColon(line: string | undefined): string | undefined {
  const value = line
    ?.split(/[:\-–]\s+/)
    .slice(1)
    .join(' - ')
    .trim();
  return value === undefined || value === '' ? undefined : value;
}

function yesNo(line: string | undefined, yes: RegExp, no: RegExp): boolean | undefined {
  if (line === undefined) return undefined;
  if (no.test(line)) return false;
  if (yes.test(line)) return true;
  return undefined;
}

export function prefillPolicy(text: string): RawValues<PolicyFieldKey> {
  const riderLine = labelledLine(
    text,
    String.raw`rider(?!\s+(?:start|commencement|inception|purchase|certificate|premium))(?:\s+name)?\s*[:\-–]`,
  );
  const entitlementLine = labelledLine(
    text,
    String.raw`ward\s+entitlement|ward\s+class|plan\s+type|coverage\s+level`,
  );
  let wardEntitlement: string | undefined;
  if (entitlementLine !== undefined) {
    if (/private/i.test(entitlementLine)) wardEntitlement = 'private';
    else if (/\bB1\b/i.test(entitlementLine)) wardEntitlement = 'public-b1';
    else if (/\b(?:class|ward)\s+A\b|\bA\s+ward\b/i.test(entitlementLine))
      wardEntitlement = 'public-a';
  }
  const noRider =
    riderLine !== undefined &&
    /[:\-–]\s*(?:none|nil|no|not\s+applicable|n\/a|-)\s*$/i.test(riderLine);
  return {
    planName: afterColon(labelledLine(text, String.raw`plan(?:\s+name)?\s*[:\-–]`)),
    wardEntitlement,
    deductible: moneyOn(
      labelledLine(text, String.raw`(?:annual\s+|yearly\s+|policy\s+year\s+)?deductible`),
    ),
    coInsuranceRate: percentOn(labelledLine(text, String.raw`co-?insurance`)),
    hasRider: riderLine === undefined ? undefined : !noRider,
    riderStartDate: new RegExp(DATE, 'i').exec(
      labelledLine(
        text,
        String.raw`rider\s+(?:start|commencement|inception|purchase|effective)\s+date`,
      ) ?? '',
    )?.[1],
    outsideEntitlementProRation: percentOn(
      labelledLine(
        text,
        String.raw`(?:pro-?ration|we\s+pay|payable)[^\r\n]*(?:above|higher|outside)[^\r\n]*(?:ward|entitlement)`,
      ) ?? labelledLine(text, String.raw`(?:ward|entitlement)[^\r\n]*pro-?ration`),
    ),
    nonPanelWithoutPreAuthProRation: percentOn(
      labelledLine(
        text,
        String.raw`[^\r\n]*non-?panel[^\r\n]*(?:pro-?ration|we\s+pay|payable)|(?:pro-?ration|we\s+pay)[^\r\n]*non-?panel`,
      ),
    ),
  };
}

function wardFromLine(
  line: string | undefined,
  isDaySurgery: boolean,
  isPrivate: boolean,
): string | undefined {
  if (line === undefined && !isDaySurgery) return undefined;
  const ward = line ?? '';
  if (isDaySurgery) {
    if (isPrivate) return 'day-private';
    return /unsubsidi[sz]ed|private\s+patient/i.test(ward)
      ? 'day-public-unsubsidised'
      : 'day-public-subsidised';
  }
  if (/single|1[-\s]?bed|private|2[-\s]?bed|4[-\s]?bed/i.test(ward) && isPrivate) return 'private';
  if (/\bB2\+/i.test(ward)) return 'public-b2plus';
  if (/\bB2\b/i.test(ward)) return 'public-b2';
  if (/\bB1\b/i.test(ward)) return 'public-b1';
  if (/\bclass\s+A\b|\bward\s+A\b|\bA\s+ward\b/i.test(ward)) return 'public-a';
  if (/\bclass\s+C\b|\bward\s+C\b|\bC\s+ward\b/i.test(ward)) return 'public-c';
  if (/single|1[-\s]?bed|private/i.test(ward)) return 'private';
  return undefined;
}

export function prefillQuote(text: string): RawValues<QuoteFieldKey> {
  // A labelled line ("Hospital: Example Private Hospital") wins; otherwise a letterhead line
  // that ends in Hospital, Medical Centre or Clinic. The label itself is never the answer.
  const labelledHospital = afterColon(
    labelledLine(text, String.raw`(?:hospital|hospital\s+name|facility|clinic)\s*[:\-–]`),
  );
  const letterhead =
    /^[^\S\r\n]*((?:[A-Z][\w'&.-]*[^\S\r\n]+){1,5}(?:Hospital|Medical Centre|Surgery Centre|Clinic)\b(?:[^\S\r\n]+\([a-z]+\))?)/m.exec(
      text,
    )?.[1];
  const hospitalName = labelledHospital ?? letterhead;
  const isPrivate = /\bprivate\b|single-bed|1-bed/i.test(text) && !/\bsubsidi[sz]ed\b/i.test(text);
  const isDaySurgery = /\bday\s+surgery\b/i.test(text);
  const procedureLine = afterColon(
    labelledLine(text, String.raw`(?:procedure|operation|surgery|planned\s+procedure)\s*[:\-–]`),
  );
  const stayLine = labelledLine(
    text,
    String.raw`(?:expected\s+|estimated\s+)?(?:length\s+of\s+stay|stay|admission)`,
  );
  const panelLine = labelledLine(text, String.raw`(?:[^\r\n]*\b)?(?:non-?panel|panel)\b`);
  const preAuthLine = labelledLine(
    text,
    String.raw`(?:[^\r\n]*\b)?(?:pre-?auth\w*|letter\s+of\s+guarantee|LOG)\b`,
  );
  return {
    procedure: procedureLine?.replace(/\s*\((?:TOSP\s*)?S[A-Z]\d{3}[A-Z]\)\s*$/i, ''),
    tospCode: /\b(S[A-Z]\d{3}[A-Z])\b/.exec(text)?.[1],
    hospitalName: hospitalName?.trim(),
    wardType: wardFromLine(
      labelledLine(text, String.raw`(?:ward|room|bed)(?:\s+type|\s+class)?\s*[:\-–]`),
      isDaySurgery,
      isPrivate,
    ),
    lengthOfStayDays:
      /(\d+)\s*(?:day|night)/i.exec(stayLine ?? '')?.[1] ?? (isDaySurgery ? '1' : undefined),
    hospitalCharges: moneyOn(
      labelledLine(text, String.raw`(?:estimated\s+)?hospital\s+(?:charges|fees?|bill)`),
    ),
    surgeonFee: moneyOn(
      labelledLine(text, String.raw`surgeon(?:'s)?(?:\s+professional)?\s+fees?|surgical\s+fees?`),
    ),
    anaesthetistFee: moneyOn(
      labelledLine(text, String.raw`ana?esthetist(?:'s)?\s+fees?|ana?esthesia\s+fees?`),
    ),
    attendanceFee: moneyOn(
      labelledLine(text, String.raw`(?:inpatient\s+|daily\s+|doctor(?:'s)?\s+)?attendance`),
    ),
    totalEstimate: moneyOn(labelledLine(text, String.raw`(?:estimated\s+|grand\s+)?total`)),
    panelDoctor: yesNo(
      panelLine,
      /\bpanel\b[^\r\n]*\b(?:yes|on\s+the\s+panel)\b|\bpanel\s+(?:doctor|surgeon|specialist)\b(?![^\r\n]*\bno\b)/i,
      /non-?panel|not\s+on[^\r\n]*panel|panel[^\r\n]*[:\-–]\s*no\b/i,
    ),
    preAuthorised: yesNo(
      preAuthLine,
      /obtained|approved|issued|granted|[:\-–]\s*yes\b/i,
      /not\s+(?:yet\s+)?(?:obtained|approved|requested)|[:\-–]\s*no\b|pending|none/i,
    ),
  };
}
