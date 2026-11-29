/**
 * Shapes of the data generated from MOH sources. Shared by the import script (data/scripts) and
 * the app, so both sides agree and the app can validate what it loads from Firestore or cache.
 */
import { z } from 'zod';
import { TOSP_TABLES } from '../calc/tospTables';

const feeRange = z.strictObject({ min: z.number().nonnegative(), max: z.number().nonnegative() });
export type FeeRange = z.infer<typeof feeRange>;

export const tospCodeSchema = z.string().regex(/^S[A-Z]\d{3}[A-Z]$/);

export const hospitalBenchmarkSchema = z.strictObject({
  careSetting: z.enum(['inpatient', 'day-surgery']),
  patientType: z.string(),
  fee: feeRange,
  averageLengthOfStayDays: z.number().nonnegative(),
  note: z.string().nullable(),
});

export const procedureBenchmarkSchema = z.strictObject({
  tospCode: tospCodeSchema,
  description: z.string(),
  footnote: z.string().nullable(),
  table: z.enum(TOSP_TABLES),
  bodyParts: z.array(z.string()),
  anatomicalSystem: z.string(),
  /** Ranges exclude GST, as published in MOH's workbook. Null when MOH shows "-". */
  surgeon: feeRange.nullable(),
  anaesthetist: feeRange.nullable(),
  hospital: z.array(hospitalBenchmarkSchema),
});
export type ProcedureBenchmark = z.infer<typeof procedureBenchmarkSchema>;

export const attendanceBenchmarkSchema = z.strictObject({
  wardType: z.string(),
  officeHoursPerDay: feeRange,
  afterOfficeBeforeMidnightPerVisit: feeRange,
  afterMidnightPerVisit: feeRange,
});

export const benchmarksFileSchema = z.strictObject({
  source: z.strictObject({
    file: z.string(),
    publisher: z.literal('Ministry of Health, Singapore'),
    url: z.url(),
    downloadedOn: z.iso.date(),
    gstInclusive: z.literal(false),
  }),
  procedures: z.array(procedureBenchmarkSchema),
  inpatientAttendance: z.array(attendanceBenchmarkSchema),
});
export type BenchmarksFile = z.infer<typeof benchmarksFileSchema>;

/** The small slice of each procedure the on-device search needs. */
export const tospIndexEntrySchema = z.strictObject({
  code: tospCodeSchema,
  description: z.string(),
  table: z.enum(TOSP_TABLES),
  bodyParts: z.array(z.string()),
  /** MOH publishes hospital fee benchmarks only for common procedures. */
  common: z.boolean(),
});
export type TospIndexEntry = z.infer<typeof tospIndexEntrySchema>;
export const tospIndexSchema = z.array(tospIndexEntrySchema);

const billFigure = z.strictObject({
  median: z.number().nonnegative(),
  p25: z.number().nonnegative(),
  p75: z.number().nonnegative(),
});

export const BILL_SETTINGS = [
  'public-day-subsidised',
  'public-day-unsubsidised',
  'private-day',
  'public-ward-c',
  'public-ward-b2',
  'public-ward-b1',
  'public-ward-a',
  'private-clinic',
  'private-inpatient',
] as const;

export const billFileSchema = z.strictObject({
  tospCode: tospCodeSchema,
  source: z.url(),
  transcribedOn: z.iso.date(),
  period: z.string(),
  gstInclusive: z.literal(true),
  overall: z.array(z.strictObject({ setting: z.enum(BILL_SETTINGS), bill: billFigure })),
  hospitals: z.array(
    z.strictObject({
      hospital: z.string(),
      sector: z.enum(['public-subsidised', 'public-unsubsidised', 'private']),
      careSetting: z.enum(['inpatient', 'day-surgery']),
      ward: z.string().nullable(),
      averageLengthOfStayDays: z.number().nonnegative(),
      bill: billFigure,
    }),
  ),
});
export type BillFile = z.infer<typeof billFileSchema>;
