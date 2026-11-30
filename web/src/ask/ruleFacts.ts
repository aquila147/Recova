/** The public rules T6 may rely on, written out from rules.v1.json so they never drift. */
import { rules } from '../calc/rules';

function dollars(value: number): string {
  return `S$${value.toLocaleString('en-SG')}`;
}

function percent(value: number): string {
  return `${String(Math.round(value * 1000) / 10)}%`;
}

export function ruleFacts(): string {
  const msl = rules.medishieldLife;
  const rider = rules.rider;
  const medisave = rules.medisave;
  return [
    `- MediShield Life deductible per policy year (age 80 and below): Class C ${dollars(msl.deductible.classC.value)}, Class B2/B2+/B1 ${dollars(msl.deductible.classB.value)}, Class A and private ${dollars(msl.deductible.classA.value)}, day surgery ${dollars(msl.deductible.daySurgery.value)}.`,
    `- MediShield Life co-insurance: ${percent(msl.coInsurance.firstBandRate.value)} of the first ${dollars(msl.coInsurance.firstBandUpTo.value)}, ${percent(msl.coInsurance.secondBandRate.value)} of the next ${dollars(msl.coInsurance.secondBandUpTo.value - msl.coInsurance.firstBandUpTo.value)}, ${percent(msl.coInsurance.aboveSecondBandRate.value)} above that. Private and unsubsidised bills are pro-rated first.`,
    '- An Integrated Shield Plan includes MediShield Life and pays more, usually as charged up to its ward entitlement, after its own deductible and typically 10% co-insurance.',
    `- Riders bought before ${rider.newRiderSoldFrom.value} (existing design) cover the deductible and co-insurance; the patient pays a ${percent(rider.legacyCoPaymentRate.value)} co-payment, capped at ${dollars(rider.legacyCoPaymentCapPerYear.value)} a year for panel or pre-authorised claims.`,
    `- Riders bought from ${rider.newRiderSoldFrom.value} (new design) do not cover the plan deductible; the patient pays it plus a ${percent(rider.newCoPaymentRate.value)} co-payment, capped at ${dollars(rider.newCoPaymentCapPerYear.value)} a year (not counting the deductible) for panel or pre-authorised claims.`,
    '- Pre-authorisation means asking the insurer to approve the treatment before admission. Without it, some plans pay less for non-panel doctors and the rider cap may not apply.',
    `- MediSave can pay up to ${dollars(medisave.inpatientFirstTwoDaysPerDay.value)} a day for the first two inpatient days and ${dollars(medisave.inpatientAfterTwoDaysPerDay.value)} a day after, ${dollars(medisave.daySurgeryPerDay.value)} a day for day surgery, plus a surgical limit by procedure table.`,
    '- Public hospitals have subsidised wards (B2, C) where the bill is much lower and MediShield Life pays more of it, and unsubsidised wards (A, B1).',
  ].join('\n');
}
