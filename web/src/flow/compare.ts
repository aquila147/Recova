/**
 * "What if" cards: the same procedure and the same cover, re-run through the calculator with
 * one thing changed. Public-hospital cards use MOH's median bill for the procedure, split
 * between ward and surgical charges in the same proportion as the user's own quote.
 */
import type { WaterfallInput } from '../calc/input';
import type { Cents } from '../calc/money';
import { isDaySurgery, type WardType } from '../calc/wards';
import { calculateWaterfall, type WaterfallResult } from '../calc/waterfall';
import type { BillFile } from '../data/schemas';

export interface CompareCard {
  id: 'panel' | 'public-subsidised' | 'public-unsubsidised';
  title: string;
  detail: string;
  /** Cash in this scenario, or null when there is no data to compare with. */
  cash: Cents | null;
  /** Scenario cash minus yours: negative means you would pay less. */
  difference: Cents | null;
  /** Gross bill used for this scenario. */
  bill: Cents | null;
}

function publicScenario(
  input: WaterfallInput,
  bill: BillFile | null,
  subsidised: boolean,
): { input: WaterfallInput; median: number } | null {
  const daySurgery = isDaySurgery(input.admission.wardType);
  const setting = daySurgery
    ? subsidised
      ? 'public-day-subsidised'
      : 'public-day-unsubsidised'
    : subsidised
      ? 'public-ward-b2'
      : 'public-ward-a';
  const wardType: WardType = daySurgery
    ? subsidised
      ? 'day-public-subsidised'
      : 'day-public-unsubsidised'
    : subsidised
      ? 'public-b2'
      : 'public-a';
  const median = bill?.overall.find((row) => row.setting === setting)?.bill.median;
  if (median === undefined) return null;

  const { charges } = input.admission;
  const total = charges.hospital + charges.surgeon + charges.anaesthetist + charges.attendance;
  const wardShare = total === 0 ? 0.5 : (charges.hospital + charges.attendance) / total;
  return {
    median,
    input: {
      ...input,
      admission: {
        ...input.admission,
        wardType,
        charges: {
          hospital: Math.round(median * wardShare * 100) / 100,
          surgeon: Math.round(median * (1 - wardShare) * 100) / 100,
          anaesthetist: 0,
          attendance: 0,
        },
      },
      // Most Shield plans treat public hospital doctors as panel; no pre-authorisation pro-ration.
      claim: { panelDoctor: true, preAuthorised: true },
    },
  };
}

export function buildComparisons(
  input: WaterfallInput,
  yours: WaterfallResult,
  bill: BillFile | null,
): CompareCard[] {
  const card = (
    id: CompareCard['id'],
    title: string,
    detail: string,
    scenario: WaterfallInput | null,
  ): CompareCard => {
    if (scenario === null) return { id, title, detail, cash: null, difference: null, bill: null };
    const result = calculateWaterfall(scenario);
    return {
      id,
      title,
      detail,
      cash: result.segments.cash,
      difference: result.segments.cash - yours.segments.cash,
      bill: result.grossBill,
    };
  };

  const alreadyPanel = input.claim.panelDoctor && input.claim.preAuthorised;
  const subsidised = publicScenario(input, bill, true);
  const unsubsidised = publicScenario(input, bill, false);
  const medianNote = (median: number) =>
    `Based on MOH's median bill of S$${median.toLocaleString('en-SG')} (2023), with your cover.`;

  return [
    card(
      'panel',
      'Panel doctor, pre-authorised',
      alreadyPanel
        ? 'Your quote already has both.'
        : 'Same quote, with a panel doctor and pre-authorisation.',
      { ...input, claim: { panelDoctor: true, preAuthorised: true } },
    ),
    card(
      'public-subsidised',
      isDaySurgery(input.admission.wardType)
        ? 'Public hospital, subsidised day surgery'
        : 'Public hospital, subsidised ward (B2)',
      subsidised === null
        ? 'MOH has no bill data for this setting.'
        : medianNote(subsidised.median),
      subsidised?.input ?? null,
    ),
    card(
      'public-unsubsidised',
      isDaySurgery(input.admission.wardType)
        ? 'Public hospital, unsubsidised day surgery'
        : 'Public hospital, unsubsidised ward (A)',
      unsubsidised === null
        ? 'MOH has no bill data for this setting.'
        : medianNote(unsubsidised.median),
      unsubsidised?.input ?? null,
    ),
  ];
}
