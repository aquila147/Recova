/**
 * Converts MOH's fee benchmarks workbook into validated JSON:
 *   shared/data/generated/benchmarks.json  every procedure with surgeon, anaesthetist and
 *                                          hospital fee ranges, plus inpatient attendance fees
 * With --sample it instead writes shared/data/sample/benchmarks.sample.json: the demo procedures
 * only, committed so a fresh clone runs without the workbook.
 *
 * Usage: npm run import:benchmarks [-- --sample] [-- path/to/workbook.xlsx]
 * The workbook is not in the repo; download it from MOH into data/raw/ (see the README).
 * MOH data is used under the Singapore Open Data Licence v1.0.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';
import {
  benchmarksFileSchema,
  type BenchmarksFile,
  type FeeRange,
  type ProcedureBenchmark,
} from '../../web/src/data/schemas.ts';

type Cell = string | number | null;
type Row = Cell[];

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const rawDir = join(repoRoot, 'data', 'raw');
const outputDir = join(repoRoot, 'shared', 'data', 'generated');
const sampleFile = join(repoRoot, 'shared', 'data', 'sample', 'benchmarks.sample.json');

/** The demo procedures, plus the alternatives the search tests accept for them. */
const SAMPLE_CODES: readonly string[] = [
  // SB701K (ACL reconstruction) is the default demo procedure; the rest are the other demo
  // procedures and the alternatives the search tests accept for them.
  'SB701K',
  'SB700K',
  'SB703K',
  'SB800K',
  'SF836A',
  'SF837A',
  'SF721A',
  'SB718K',
  'SB808K',
  'SB715K',
  'SL807L',
  'SL808L',
  'SL809L',
  'SB710S',
  'SB711S',
  'SF702C',
  'SF703C',
  'SF704C',
  'SF706C',
];

/** The newest MOH workbook in data/raw, by the download date in its filename. */
function findWorkbook(): string | null {
  if (!existsSync(rawDir)) return null;
  const newest = readdirSync(rawDir)
    .filter((name) => /^moh-fee-benchmarks-\d{4}-\d{2}-\d{2}\.xlsx$/.test(name))
    .sort()
    .at(-1);
  return newest === undefined ? null : join(rawDir, newest);
}

function readRows(workbook: XLSX.WorkBook, sheetName: string): Row[] {
  const sheet = workbook.Sheets[sheetName];
  if (sheet === undefined) {
    throw new Error(`Sheet "${sheetName}" not found; MOH may have changed the workbook layout.`);
  }
  return XLSX.utils.sheet_to_json<Row>(sheet, { header: 1, defval: null, raw: true });
}

function text(cell: Cell | undefined): string {
  return cell === null || cell === undefined ? '' : String(cell).replace(/\s+/g, ' ').trim();
}

/** Finds the header row by a column title and returns each wanted title's column index. */
function locateColumns(
  rows: Row[],
  titles: readonly string[],
): { headerIndex: number; columns: number[][] } {
  const headerIndex = rows.findIndex((row) => row.some((cell) => text(cell) === 'TOSP'));
  const header = rows[headerIndex];
  if (header === undefined) {
    throw new Error('Could not find a header row containing "TOSP".');
  }
  const columns = titles.map((title) => {
    const matches = header.flatMap((cell, index) => (text(cell).startsWith(title) ? [index] : []));
    if (matches.length === 0) {
      throw new Error(`Column "${title}" not found.`);
    }
    return matches;
  });
  return { headerIndex, columns };
}

function at(row: Row, index: number | undefined): Cell {
  return index === undefined ? null : (row[index] ?? null);
}

function range(minCell: Cell, maxCell: Cell): FeeRange | null {
  if (typeof minCell !== 'number' || typeof maxCell !== 'number') {
    return null;
  }
  return { min: minCell, max: maxCell };
}

function parseSurgeonAndAnaesthetist(rows: Row[]): ProcedureBenchmark[] {
  const titles = [
    'Body Part 1',
    'Body Part 2',
    'Anatomical system',
    'TOSP',
    'Description',
    'TOSP table',
    'Lower bound',
    'Upper bound',
  ] as const;
  const { headerIndex, columns } = locateColumns(rows, titles);
  const [part1, part2, system, code, description, table, lower, upper] = columns;
  const procedures: ProcedureBenchmark[] = [];

  for (const row of rows.slice(headerIndex + 1)) {
    const tospCode = text(at(row, code?.[0]));
    if (!/^S[A-Z]\d{3}[A-Z]$/.test(tospCode)) {
      // Age-split variants such as "SH808P <= 6M" are paediatric, outside Recova's adult scope.
      if (/^S[A-Z]\d{3}[A-Z]\s/.test(tospCode)) {
        console.warn(`Skipped age-specific variant "${tospCode}" (paediatric, out of scope).`);
      }
      continue;
    }
    // Descriptions sometimes carry a "Footnote: ..." paragraph after the procedure name.
    const [name = '', ...footnoteParts] = String(at(row, description?.[0]) ?? '').split(
      /Footnote:/i,
    );
    const footnote = text(footnoteParts.join(' '));
    procedures.push({
      tospCode,
      description: text(name),
      footnote: footnote === '' ? null : footnote,
      table: text(at(row, table?.[0])) as ProcedureBenchmark['table'],
      bodyParts: [text(at(row, part1?.[0])), text(at(row, part2?.[0]))].filter(
        (part) => part !== '' && part !== '-',
      ),
      anatomicalSystem: text(at(row, system?.[0])),
      surgeon: range(at(row, lower?.[0]), at(row, upper?.[0])),
      anaesthetist: range(at(row, lower?.[1]), at(row, upper?.[1])),
      hospital: [],
    });
  }
  return procedures;
}

function addHospitalBenchmarks(rows: Row[], procedures: Map<string, ProcedureBenchmark>): void {
  const titles = [
    'TOSP',
    'Care Setting',
    'Patient Type',
    'Lower bound',
    'Upper bound',
    'Average Length',
    'Explanatory',
  ] as const;
  const { headerIndex, columns } = locateColumns(rows, titles);
  const [code, careSetting, patientType, lower, upper, lengthOfStay, notes] = columns;

  for (const row of rows.slice(headerIndex + 1)) {
    const procedure = procedures.get(text(at(row, code?.[0])));
    const fee = range(at(row, lower?.[0]), at(row, upper?.[0]));
    if (procedure === undefined || fee === null) {
      continue;
    }
    const note = text(at(row, notes?.[0])).replace(/^Note:\s*/i, '');
    procedure.hospital.push({
      careSetting: text(at(row, careSetting?.[0])).toLowerCase().startsWith('day')
        ? 'day-surgery'
        : 'inpatient',
      patientType: text(at(row, patientType?.[0])),
      fee,
      averageLengthOfStayDays: Number(at(row, lengthOfStay?.[0])),
      note: note === '' ? null : note,
    });
  }
}

function parseDollarRange(cell: Cell): FeeRange {
  const match = /\$\s*([\d,]+)\s*to\s*\$\s*([\d,]+)/.exec(text(cell));
  if (match?.[1] === undefined || match[2] === undefined) {
    throw new Error(`Unexpected attendance fee format: "${text(cell)}"`);
  }
  return { min: Number(match[1].replace(/,/g, '')), max: Number(match[2].replace(/,/g, '')) };
}

function parseAttendance(rows: Row[]): BenchmarksFile['inpatientAttendance'] {
  return rows
    .map((row) => row.filter((cell) => text(cell) !== ''))
    .filter((cells) => cells.length === 4 && text(cells[1]).startsWith('$'))
    .map(([ward, office, beforeMidnight, afterMidnight]) => ({
      wardType: text(ward ?? null),
      officeHoursPerDay: parseDollarRange(office ?? null),
      afterOfficeBeforeMidnightPerVisit: parseDollarRange(beforeMidnight ?? null),
      afterMidnightPerVisit: parseDollarRange(afterMidnight ?? null),
    }));
}

function parseWorkbook(workbookPath: string): BenchmarksFile {
  const downloadedOn = /(\d{4}-\d{2}-\d{2})/.exec(basename(workbookPath))?.[1];
  if (downloadedOn === undefined) {
    throw new Error(
      'The workbook filename must include its download date, e.g. moh-fee-benchmarks-2026-11-30.xlsx',
    );
  }
  const workbook = XLSX.read(readFileSync(workbookPath), { type: 'buffer' });
  const procedures = parseSurgeonAndAnaesthetist(readRows(workbook, 'Surg & Ana Single TOSP FB'));
  const byCode = new Map(procedures.map((procedure) => [procedure.tospCode, procedure]));
  addHospitalBenchmarks(readRows(workbook, 'Surg Hospital Single TOSP FB'), byCode);

  return benchmarksFileSchema.parse({
    source: {
      file: `data/raw/${basename(workbookPath)}`,
      publisher: 'Ministry of Health, Singapore',
      url: 'https://www.moh.gov.sg/managing-expenses/bills-and-fee-benchmarks/hospital-bills-and-fee-benchmarks/',
      downloadedOn,
      gstInclusive: false,
    },
    procedures,
    inpatientAttendance: parseAttendance(readRows(workbook, 'Inpatient Attendance FB')),
  } satisfies BenchmarksFile);
}

function writeSample(benchmarks: BenchmarksFile): void {
  const procedures = benchmarks.procedures.filter((procedure) =>
    SAMPLE_CODES.includes(procedure.tospCode),
  );
  const missing = SAMPLE_CODES.filter(
    (code) => !procedures.some((procedure) => procedure.tospCode === code),
  );
  if (missing.length > 0) {
    throw new Error(`Sample codes missing from the workbook: ${missing.join(', ')}`);
  }
  mkdirSync(dirname(sampleFile), { recursive: true });
  writeFileSync(
    sampleFile,
    `${JSON.stringify({ ...benchmarks, procedures }, null, 2)}
`,
  );
  console.log(`Wrote ${String(procedures.length)} sample procedures to ${sampleFile}`);
}

function writeGenerated(benchmarks: BenchmarksFile): void {
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(
    join(outputDir, 'benchmarks.json'),
    `${JSON.stringify(benchmarks)}
`,
  );
  const withHospital = benchmarks.procedures.filter((procedure) => procedure.hospital.length > 0);
  console.log(
    `Imported ${String(benchmarks.procedures.length)} procedures (${String(withHospital.length)} with hospital fees) and ${String(benchmarks.inpatientAttendance.length)} attendance rows into ${outputDir}`,
  );
}

function main(): void {
  const args = process.argv.slice(2);
  const sampleOnly = args.includes('--sample');
  const workbookPath = args.find((arg) => !arg.startsWith('--')) ?? findWorkbook();
  if (workbookPath === null) {
    // A fresh clone has no workbook; the app then uses the committed sample and Firestore.
    console.warn(
      'No MOH workbook in data/raw/, so the full benchmarks were not built. The app will use the committed sample (and Firestore when signed in). To build them, download the fee benchmarks Excel from MOH as data/raw/moh-fee-benchmarks-YYYY-MM-DD.xlsx (see the README).',
    );
    return;
  }
  const benchmarks = parseWorkbook(workbookPath);
  if (sampleOnly) {
    writeSample(benchmarks);
  } else {
    writeGenerated(benchmarks);
  }
}

main();
