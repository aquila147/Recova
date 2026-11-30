/**
 * Turns the fields read from the policy and quote (after the user has checked them) into the
 * calculator's input. Anything the calculator cannot do without is reported as missing rather
 * than guessed; softer gaps get a sensible, stated default.
 */
import type { WaterfallInput } from '../calc/input';
import type { TospTable } from '../calc/tospTables';
import {
  WARD_ENTITLEMENTS,
  WARD_TYPES,
  isDaySurgery,
  type WardEntitlement,
  type WardType,
} from '../calc/wards';
import type { FieldValue } from '../extraction/fields';

type Values = Readonly<Record<string, FieldValue>>;

export type Coverage =
  { kind: 'medishield-life-only' } | { kind: 'integrated-shield-plan'; policy: Values };

export type MappingResult =
  { ok: true; input: WaterfallInput; notes: string[] } | { ok: false; missing: string[] };

function money(value: FieldValue | undefined): number | null {
  return typeof value === 'number' && value >= 0 ? value : null;
}

function rate(value: FieldValue | undefined): number | null {
  return typeof value === 'number' && value >= 0 && value <= 1 ? value : null;
}

function isWardType(value: FieldValue | undefined): value is WardType {
  return typeof value === 'string' && (WARD_TYPES as readonly string[]).includes(value);
}

function isEntitlement(value: FieldValue | undefined): value is WardEntitlement {
  return typeof value === 'string' && (WARD_ENTITLEMENTS as readonly string[]).includes(value);
}

export function toWaterfallInput(options: {
  coverage: Coverage;
  quote: Values;
  tableFor: (tospCode: string) => TospTable | null;
  /** Answered on the result step; Singapore Citizen unless the user says otherwise. */
  residency?: WaterfallInput['residency'];
  /** Optional; null means unknown, so only the withdrawal limits apply. */
  medisaveBalance?: number | null;
}): MappingResult {
  const { coverage, quote, tableFor, residency = 'citizen', medisaveBalance = null } = options;
  const missing: string[] = [];
  const notes: string[] = [];

  const wardType = quote.wardType;
  if (!isWardType(wardType)) missing.push('Ward type on your quote');

  const tospCode = typeof quote.tospCode === 'string' ? quote.tospCode : null;
  const tospTable = tospCode === null ? null : tableFor(tospCode);
  if (tospTable === null) missing.push('The procedure, matched to its MOH code');

  let days = typeof quote.lengthOfStayDays === 'number' ? quote.lengthOfStayDays : null;
  if (days === null && isWardType(wardType) && isDaySurgery(wardType)) days = 1;
  if (days === null || days < 1) missing.push('Length of stay');

  const charges = {
    hospital: money(quote.hospitalCharges),
    surgeon: money(quote.surgeonFee),
    anaesthetist: money(quote.anaesthetistFee),
    attendance: money(quote.attendanceFee),
  };
  if (Object.values(charges).every((charge) => charge === null))
    missing.push('At least one charge from your quote');
  for (const [line, amount] of Object.entries(charges)) {
    if (amount === null) notes.push(`No ${line} charge was on your quote, so S$0 was used for it.`);
  }

  if (quote.panelDoctor === null || quote.panelDoctor === undefined) {
    notes.push(
      'Your quote does not say whether your doctor is on your insurer’s panel, so we assumed not. That can only make the estimate higher.',
    );
  }
  if (quote.preAuthorised === null || quote.preAuthorised === undefined) {
    notes.push('Your quote does not mention pre-authorisation, so we assumed none.');
  }

  let insurance: WaterfallInput['coverage'] = { kind: 'medishield-life-only' };
  if (coverage.kind === 'integrated-shield-plan') {
    const { policy } = coverage;
    if (!isEntitlement(policy.wardEntitlement)) missing.push('Ward entitlement on your policy');
    const hasRider = policy.hasRider === true;
    if (policy.hasRider === null || policy.hasRider === undefined) {
      notes.push('Your policy does not say whether you have a rider, so we assumed none.');
    }
    insurance = {
      kind: 'integrated-shield-plan',
      wardEntitlement: isEntitlement(policy.wardEntitlement) ? policy.wardEntitlement : 'private',
      deductible: money(policy.deductible),
      coInsuranceRate: rate(policy.coInsuranceRate),
      outsideEntitlementProRation: rate(policy.outsideEntitlementProRation),
      nonPanelWithoutPreAuthProRation: rate(policy.nonPanelWithoutPreAuthProRation),
      rider: hasRider
        ? {
            purchasedOn: typeof policy.riderStartDate === 'string' ? policy.riderStartDate : null,
            riderDesign: null,
          }
        : null,
    };
  }

  if (missing.length > 0 || !isWardType(wardType) || tospTable === null || days === null) {
    return { ok: false, missing };
  }
  return {
    ok: true,
    notes,
    input: {
      residency,
      admission: {
        wardType,
        days,
        tospTable,
        charges: {
          hospital: charges.hospital ?? 0,
          surgeon: charges.surgeon ?? 0,
          anaesthetist: charges.anaesthetist ?? 0,
          attendance: charges.attendance ?? 0,
        },
      },
      coverage: insurance,
      claim: {
        panelDoctor: quote.panelDoctor === true,
        preAuthorised: quote.preAuthorised === true,
      },
      medisaveBalance,
    },
  };
}
