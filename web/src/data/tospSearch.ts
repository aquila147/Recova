/**
 * On-device procedure search over the TOSP list. Runs entirely in the browser: the words a
 * patient types never leave the device here (T4 only sends the top candidates to the cloud).
 *
 * Patients say "knee scope" or "piles"; MOH writes "Knee, Therapeutic Arthroscopy" and
 * "Haemorrhoidectomy". So each query word is expanded through a small everyday-to-clinical
 * synonym list, then matched against description and body-part words by exact, prefix, stem
 * or one-typo similarity.
 */
import type { TospIndexEntry } from './schemas';

export interface SearchResult {
  entry: TospIndexEntry;
  score: number;
}

/**
 * Everyday words → clinical stems that appear in MOH descriptions, most likely first: earlier
 * synonyms weigh slightly more, so "keyhole" leans to arthroscopy before other MIS surgery.
 */
const SYNONYMS: Readonly<Record<string, readonly string[]>> = {
  scope: ['scop'],
  camera: ['scop'],
  keyhole: ['arthroscop', 'laparoscop', 'scop', 'mis'],
  piles: ['haemorrhoid'],
  bum: ['anus'],
  anal: ['anus'],
  bowel: ['colon', 'intestine'],
  gut: ['intestine'],
  stomach: ['stomach', 'gastr'],
  gallstones: ['gallbladder', 'cholecystectomy'],
  gallstone: ['gallbladder', 'cholecystectomy'],
  cartilage: ['menisc', 'cartilage'],
  meniscus: ['menisc'],
  // "torn" adds nothing the next word (meniscus, ACL, cuff) does not already say.
  torn: [],
  tear: ['repair', 'tear'],
  rotator: ['cuff'],
  removal: ['excision', 'removal', 'ectomy', 'extraction'],
  remove: ['excision', 'removal', 'ectomy', 'extraction'],
  replacement: ['replacement', 'implant', 'arthroplasty'],
  new: ['implant', 'replacement'],
  eye: ['eye', 'lens', 'ocular'],
  lens: ['lens', 'ocular'],
  acl: ['ligament', 'reconstruction'],
  pcl: ['ligament', 'reconstruction'],
  cruciate: ['acl', 'pcl'],
  operation: [],
  surgery: [],
  op: [],
  procedure: [],
  the: [],
  my: [],
  a: [],
  of: [],
  with: [],
  into: [],
  for: [],
  and: [],
};

/** British spellings are what MOH uses. */
const SPELLING: Readonly<Record<string, string>> = {
  hemorrhoid: 'haemorrhoid',
  hemorrhoids: 'haemorrhoids',
  hemorrhoidectomy: 'haemorrhoidectomy',
  esophagus: 'oesophagus',
  anesthesia: 'anaesthesia',
  colonscopy: 'colonoscopy',
};

const WORD_PATTERN = /[a-z0-9]+/g;

/** Light stemming so "arthroscopic", "arthroscopy" and "meniscal" meet their relatives. */
function stem(word: string): string {
  let result = word.endsWith('ies') ? `${word.slice(0, -3)}y` : word;
  if (result.length > 4 && result.endsWith('s') && !/(ss|us)$/.test(result)) {
    result = result.slice(0, -1);
  }
  return result.length > 6 ? result.replace(/(ic|y|al|e)$/, '') : result;
}

function words(value: string): string[] {
  return (value.toLowerCase().match(WORD_PATTERN) ?? []).map((word) =>
    stem(SPELLING[word] ?? word),
  );
}

/** Recova covers adults; child-only variants rank below adult ones unless asked for. */
const PAEDIATRIC_WORDS = new Set(
  ['paediatric', 'juvenile', 'infant', 'neonate', 'children', 'child'].map(stem),
);

/** Levenshtein distance capped at 2, enough to forgive one typo. */
function withinOneEdit(left: string, right: string): boolean {
  if (Math.abs(left.length - right.length) > 1) return false;
  let edits = 0;
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) {
      i += 1;
      j += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (left.length > right.length) i += 1;
    else if (right.length > left.length) j += 1;
    else {
      i += 1;
      j += 1;
    }
  }
  return edits + (left.length - i) + (right.length - j) <= 1;
}

/** How well one query term matches one document word, from 0 to 1. */
function termMatch(term: string, word: string): number {
  if (term === word) return 1;
  if (term.length >= 3 && word.startsWith(term)) return 0.85;
  if (word.length >= 5 && term.startsWith(word)) return 0.8;
  if (term.length >= 4 && word.includes(term)) return 0.75;
  if (term.length >= 5 && withinOneEdit(term, word)) return 0.6;
  return 0;
}

interface PreparedEntry {
  entry: TospIndexEntry;
  descriptionWords: string[];
  bodyPartWords: string[];
  /** The leading words before the first comma name the organ, e.g. "Knee". */
  leadWords: string[];
  paediatric: boolean;
}

export interface TospSearchIndex {
  search(query: string, limit?: number): SearchResult[];
}

/** Each query word becomes a group of acceptable terms; a group scores its best match. */
function queryGroups(query: string): string[][] {
  return (query.toLowerCase().match(WORD_PATTERN) ?? [])
    .map((raw) => {
      const word = stem(SPELLING[raw] ?? raw);
      const synonyms = SYNONYMS[raw];
      if (synonyms === undefined) return [word];
      return synonyms.length === 0 ? [] : [word, ...synonyms.map(stem)];
    })
    .filter((group) => group.length > 0);
}

function bestMatch(group: readonly string[], documentWords: readonly string[]): number {
  let best = 0;
  for (const [position, term] of group.entries()) {
    // The word the patient typed counts most, then each synonym a little less than the last.
    const weight = position === 0 ? 1 : 0.9 - 0.02 * (position - 1);
    for (const word of documentWords) {
      best = Math.max(best, termMatch(term, word) * weight);
    }
  }
  return best;
}

function scoreEntry(
  prepared: PreparedEntry,
  groups: readonly string[][],
  wantsPaediatric: boolean,
): number {
  let score = 0;
  let matchedGroups = 0;
  for (const group of groups) {
    const inDescription = bestMatch(group, prepared.descriptionWords);
    const inBodyPart = bestMatch(group, prepared.bodyPartWords) * 1.1;
    // Matching the organ named first ("Knee, ...") is a small bonus, for typed words only.
    const inLead = bestMatch(group.slice(0, 1), prepared.leadWords) * 0.3;
    const groupScore = Math.max(inDescription, inBodyPart) + inLead;
    if (groupScore > 0) matchedGroups += 1;
    score += groupScore;
  }
  if (matchedGroups === 0) return 0;
  // Reward covering every idea in the query; prefer common procedures (MOH publishes hospital
  // benchmarks only for those) and plainer, shorter descriptions on ties.
  const coverage = matchedGroups / groups.length;
  const commonBonus = prepared.entry.common ? 0.2 : 0;
  const paediatricPenalty = prepared.paediatric && !wantsPaediatric ? 0.5 : 0;
  return (
    score * (0.5 + coverage) +
    commonBonus -
    paediatricPenalty -
    prepared.descriptionWords.length * 0.01
  );
}

export function createTospSearchIndex(entries: readonly TospIndexEntry[]): TospSearchIndex {
  const prepared: PreparedEntry[] = entries.map((entry) => ({
    entry,
    descriptionWords: words(entry.description),
    bodyPartWords: entry.bodyParts.flatMap(words),
    leadWords: words(entry.description.split(',')[0] ?? ''),
    paediatric: words(entry.description).some((word) => PAEDIATRIC_WORDS.has(word)),
  }));
  const byCode = new Map(entries.map((entry) => [entry.code, entry]));

  return {
    search(query, limit = 5) {
      const code = query.trim().toUpperCase();
      const exact = byCode.get(code);
      if (exact !== undefined) {
        return [{ entry: exact, score: Number.POSITIVE_INFINITY }];
      }
      const groups = queryGroups(query);
      if (groups.length === 0) return [];
      const wantsPaediatric = words(query).some((word) => PAEDIATRIC_WORDS.has(word));
      return prepared
        .map((item) => ({ entry: item.entry, score: scoreEntry(item, groups, wantsPaediatric) }))
        .filter((result) => result.score > 0)
        .sort(
          (left, right) =>
            right.score - left.score || left.entry.code.localeCompare(right.entry.code),
        )
        .slice(0, limit);
    },
  };
}
