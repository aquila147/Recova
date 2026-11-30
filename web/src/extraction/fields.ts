/**
 * The fields T2 reads from a policy schedule and T3 reads from a hospital quote. None of them is
 * personal: names, NRIC and policy numbers are scrubbed before extraction and never asked for.
 */
import { WARD_ENTITLEMENTS, WARD_TYPES } from '../calc/wards';

export type FieldKind =
  'money' | 'rate' | 'date' | 'integer' | 'boolean' | 'text' | 'tosp' | 'enum';
export type FieldValue = string | number | boolean | null;

export interface FieldSpec {
  key: string;
  label: string;
  kind: FieldKind;
  /** Allowed values for enum fields. */
  options?: readonly string[];
  /** What the user sees for each option. */
  optionLabels?: Readonly<Record<string, string>>;
  /** One line telling the model (and the user) what the field means. */
  hint: string;
  /** Often absent from real documents; blank is a normal answer. */
  optional?: boolean;
}

export const POLICY_FIELDS = [
  {
    key: 'planName',
    label: 'Plan name',
    kind: 'text',
    hint: 'Name of the Integrated Shield Plan.',
  },
  {
    key: 'wardEntitlement',
    label: 'Ward entitlement',
    kind: 'enum',
    options: WARD_ENTITLEMENTS,
    optionLabels: {
      private: 'Private hospital',
      'public-a': 'Public hospital, Class A',
      'public-b1': 'Public hospital, Class B1',
    },
    hint: 'Highest ward fully covered: "private", "public-a" or "public-b1".',
  },
  { key: 'deductible', label: 'Deductible', kind: 'money', hint: 'Yearly deductible in dollars.' },
  {
    key: 'coInsuranceRate',
    label: 'Co-insurance',
    kind: 'rate',
    hint: 'Co-insurance as a fraction, e.g. 0.1 for 10%.',
  },
  {
    key: 'hasRider',
    label: 'Has a rider',
    kind: 'boolean',
    hint: 'true if a rider is attached, false if the schedule says none.',
  },
  {
    key: 'riderStartDate',
    label: 'Rider start date',
    kind: 'date',
    hint: 'Date the rider was bought or started, as YYYY-MM-DD.',
    optional: true,
  },
  {
    key: 'outsideEntitlementProRation',
    label: 'Pro-ration above your ward',
    kind: 'rate',
    hint: 'Share of the bill paid when staying in a ward above the entitlement, e.g. 0.5.',
    optional: true,
  },
  {
    key: 'nonPanelWithoutPreAuthProRation',
    label: 'Pro-ration for non-panel doctors',
    kind: 'rate',
    hint: 'Share of the bill paid for a non-panel doctor without pre-authorisation, e.g. 0.85.',
    optional: true,
  },
] as const satisfies readonly FieldSpec[];

export const QUOTE_FIELDS = [
  { key: 'procedure', label: 'Procedure', kind: 'text', hint: 'Name of the operation as written.' },
  {
    key: 'tospCode',
    label: 'MOH procedure code',
    kind: 'tosp',
    hint: 'TOSP code like SB701K, only if printed.',
  },
  { key: 'hospitalName', label: 'Hospital', kind: 'text', hint: 'Name of the hospital or clinic.' },
  {
    key: 'wardType',
    label: 'Ward type',
    kind: 'enum',
    options: WARD_TYPES,
    optionLabels: {
      private: 'Private hospital ward',
      'public-a': 'Public, Class A',
      'public-b1': 'Public, Class B1',
      'public-b2plus': 'Public, Class B2+',
      'public-b2': 'Public, Class B2',
      'public-c': 'Public, Class C',
      'day-private': 'Day surgery, private',
      'day-public-unsubsidised': 'Day surgery, public unsubsidised',
      'day-public-subsidised': 'Day surgery, public subsidised',
    },
    hint: 'One of the listed ward types; "private" for a private hospital ward, "day-private" for private day surgery.',
  },
  {
    key: 'lengthOfStayDays',
    label: 'Length of stay (days)',
    kind: 'integer',
    hint: 'Expected days in hospital; 1 for day surgery.',
  },
  {
    key: 'hospitalCharges',
    label: 'Hospital charges',
    kind: 'money',
    hint: 'Room, theatre, implants, medicines.',
  },
  { key: 'surgeonFee', label: 'Surgeon fee', kind: 'money', hint: "Surgeon's fee." },
  { key: 'anaesthetistFee', label: 'Anaesthetist fee', kind: 'money', hint: "Anaesthetist's fee." },
  {
    key: 'attendanceFee',
    label: 'Doctor attendance fees',
    kind: 'money',
    hint: 'Inpatient attendance or daily doctor fees.',
    optional: true,
  },
  {
    key: 'totalEstimate',
    label: 'Estimated total',
    kind: 'money',
    hint: 'The total of the estimate.',
    optional: true,
  },
  {
    key: 'panelDoctor',
    label: 'Panel doctor',
    kind: 'boolean',
    hint: "true if the surgeon is on the insurer's panel, false if stated non-panel.",
  },
  {
    key: 'preAuthorised',
    label: 'Pre-authorised',
    kind: 'boolean',
    hint: 'true if pre-authorisation or a letter of guarantee was obtained.',
  },
] as const satisfies readonly FieldSpec[];

export type PolicyFieldKey = (typeof POLICY_FIELDS)[number]['key'];
export type QuoteFieldKey = (typeof QUOTE_FIELDS)[number]['key'];
