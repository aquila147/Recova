import { describe, expect, it } from 'vitest';
import { loadBundledBenchmarks } from './bundledBenchmarks';
import { toTospIndex } from './tospIndex';
import { createTospSearchIndex } from './tospSearch';

// Ranking only means something against all ~2,200 procedures, so these tests need the full data
// built from the MOH workbook; the sample-only path is covered in benchmarkRepository.test.ts.
const local = await loadBundledBenchmarks();
const index = createTospSearchIndex(toTospIndex(local.benchmarks.procedures));

const KNEE_ARTHROSCOPY = ['SB718K', 'SB808K'];
// A torn meniscus is either trimmed (meniscectomy) or repaired; both are right answers.
const KNEE_MENISCUS = [...KNEE_ARTHROSCOPY, 'SB715K'];
const ACL_RECONSTRUCTION = ['SB701K'];
const CATARACT = ['SL807L', 'SL808L', 'SL809L'];
const HAEMORRHOIDS = ['SF836A', 'SF837A', 'SF721A'];
const ROTATOR_CUFF = ['SB710S', 'SB711S'];
const COLONOSCOPY = ['SF702C', 'SF703C', 'SF704C', 'SF706C'];

/** 35 everyday phrasings for the demo procedures, each with the codes that count as right. */
const PHRASINGS: readonly (readonly [string, readonly string[]])[] = [
  ['ACL', ACL_RECONSTRUCTION],
  ['ACL surgery', ACL_RECONSTRUCTION],
  ['torn ACL', ACL_RECONSTRUCTION],
  ['knee ligament surgery', ACL_RECONSTRUCTION],
  ['cruciate ligament', ACL_RECONSTRUCTION],
  ['knee scope', KNEE_ARTHROSCOPY],
  ['knee arthroscopy', KNEE_ARTHROSCOPY],
  ['keyhole knee surgery', KNEE_ARTHROSCOPY],
  ['arthroscopic knee', KNEE_ARTHROSCOPY],
  ['torn meniscus', KNEE_MENISCUS],
  ['knee cartilage tear', KNEE_MENISCUS],
  ['meniscectomy', KNEE_ARTHROSCOPY],
  ['cataract', CATARACT],
  ['cataract surgery', CATARACT],
  ['cataract operation right eye', CATARACT],
  ['eye lens replacement', CATARACT],
  ['cataract removal with lens implant', CATARACT],
  ['piles surgery', HAEMORRHOIDS],
  ['haemorrhoids', HAEMORRHOIDS],
  ['hemorrhoid removal', HAEMORRHOIDS],
  ['haemorrhoidectomy', HAEMORRHOIDS],
  ['piles operation', HAEMORRHOIDS],
  ['stapled haemorrhoidectomy', HAEMORRHOIDS],
  ['rotator cuff repair', ROTATOR_CUFF],
  ['shoulder cuff repair', ROTATOR_CUFF],
  ['torn rotator cuff', ROTATOR_CUFF],
  ['shoulder decompression', ROTATOR_CUFF],
  ['rotator cuff surgery', ROTATOR_CUFF],
  ['colonoscopy', COLONOSCOPY],
  ['colon scope', COLONOSCOPY],
  ['bowel scope', COLONOSCOPY],
  ['colonoscopy with biopsy', COLONOSCOPY],
  ['camera into colon', COLONOSCOPY],
  ['colonoscopy polyp removal', COLONOSCOPY],
  ['colonscopy', COLONOSCOPY],
];

function topCodes(query: string): string[] {
  return index.search(query, 3).map((result) => result.entry.code);
}

describe.skipIf(local.source !== 'bundled-full')('TOSP search over the full MOH list', () => {
  it('finds the knee arthroscopy code in the top 3 for "knee scope"', () => {
    expect(topCodes('knee scope').some((code) => KNEE_ARTHROSCOPY.includes(code))).toBe(true);
  });

  it('puts a right code in the top 3 for at least 90% of 35 everyday phrasings', () => {
    const misses = PHRASINGS.filter(
      ([query, accepted]) => !topCodes(query).some((code) => accepted.includes(code)),
    ).map(([query]) => `${query} → ${topCodes(query).join(', ')}`);
    expect(PHRASINGS).toHaveLength(35);
    expect(misses.length, `Missed:\n${misses.join('\n')}`).toBeLessThanOrEqual(3);
  });

  it.each(['ACL', 'ACL surgery', 'torn ACL', 'knee ligament surgery', 'cruciate ligament'])(
    'puts the demo ACL reconstruction (SB701K) in the top 3 for "%s"',
    (query) => {
      expect(topCodes(query)).toContain('SB701K');
    },
  );

  it('returns an exact code match first', () => {
    expect(topCodes('sf836a')).toEqual(['SF836A']);
  });

  it('returns nothing for filler words alone', () => {
    expect(index.search('the operation')).toEqual([]);
  });
});
