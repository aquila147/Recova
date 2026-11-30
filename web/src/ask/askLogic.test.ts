import { describe, expect, it } from 'vitest';
import answerPrompt from '../../../shared/prompts/t6-answer-question.v1.md?raw';
import { extractPrompt, fillPrompt } from '../ai/promptFile';
import { calculateWaterfall } from '../calc/waterfall';
import type { SearchResult } from '../data/tospSearch';
import { loadExtractionFixtures } from '../extraction/fixtureRun';
import { sampleTableFor } from '../flow/demoCase';
import { decideMatch, pickFromReply } from '../flow/procedureMatch';
import { toWaterfallInput } from '../flow/toWaterfallInput';
import personal from '../../../shared/fixtures/privacy/fake-personal-values.json';
import { cloudPayloadSchema } from '../privacy/cloudPayloads';
import {
  answerCacheKey,
  buildQuestionPayload,
  CLOSING_LINE,
  finaliseAnswer,
  questionsUsed,
  recordQuestionUsed,
  SUGGESTED_QUESTIONS,
} from './askLogic';
import { ruleFacts } from './ruleFacts';

const fixtures = loadExtractionFixtures();
const mapped = toWaterfallInput({
  coverage: {
    kind: 'integrated-shield-plan',
    policy: fixtures.find((f) => f.name === 'policy-1.txt')?.expected ?? {},
  },
  quote: fixtures.find((f) => f.name === 'quote-1.txt')?.expected ?? {},
  tableFor: sampleTableFor,
});
if (!mapped.ok) throw new Error('The sample ACL case is incomplete.');
const result = calculateWaterfall(mapped.input);

describe('T6 question payload', () => {
  const payload = buildQuestionPayload(mapped.input, result, 'SB701K', SUGGESTED_QUESTIONS[0]);

  it('passes the cloud allowlist and carries no personal value from the documents', () => {
    expect(cloudPayloadSchema.safeParse(payload).success).toBe(true);
    const json = JSON.stringify(payload);
    for (const value of personal.values) expect(json).not.toContain(value);
  });

  it('rounds the figures to S$10 and resolves the rider design', () => {
    expect(payload.figures).toEqual({
      grossBill: 28520,
      medishieldLife: 0,
      integratedShieldPlan: 22520,
      rider: 1250,
      medisave: 3900,
      cash: 850,
    });
    expect(payload.coverage).toMatchObject({ riderDesign: 'new', panelDoctor: true });
  });

  it('caps the question at 300 characters', () => {
    expect(
      buildQuestionPayload(mapped.input, result, 'SB701K', 'x'.repeat(400)).question,
    ).toHaveLength(300);
  });
});

describe('finaliseAnswer', () => {
  it('strips markdown and ends with the closing line once', () => {
    expect(
      finaliseAnswer(
        '**Riders** bought from April 2026 do not cover it. Check with your insurer to confirm.',
      ),
    ).toBe(`Riders bought from April 2026 do not cover it. ${CLOSING_LINE}`);
  });

  it('keeps answers under 120 words, cutting at a sentence', () => {
    const long = Array.from(
      { length: 30 },
      (_, i) => `Sentence ${String(i)} has exactly six words.`,
    ).join(' ');
    const answer = finaliseAnswer(long);
    expect(answer.split(/\s+/).length).toBeLessThanOrEqual(120 + CLOSING_LINE.split(' ').length);
    expect(answer.endsWith(CLOSING_LINE)).toBe(true);
  });
});

describe('quota and cache', () => {
  it('counts questions per user per day', () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    };
    const day = new Date('2026-11-30T10:00:00Z');
    recordQuestionUsed(storage, 'u1', day);
    recordQuestionUsed(storage, 'u1', day);
    expect(questionsUsed(storage, 'u1', day)).toBe(2);
    expect(questionsUsed(storage, 'u1', new Date('2026-12-01T10:00:00Z'))).toBe(0);
    expect(questionsUsed(storage, 'u2', day)).toBe(0);
  });

  it('caches suggested questions per parameter set, never free text', () => {
    const suggested = buildQuestionPayload(mapped.input, result, 'SB701K', SUGGESTED_QUESTIONS[1]);
    const free = buildQuestionPayload(
      mapped.input,
      result,
      'SB701K',
      'Can I use my spouse MediSave?',
    );
    const otherCase = buildQuestionPayload(
      { ...mapped.input, claim: { panelDoctor: false, preAuthorised: false } },
      result,
      'SB701K',
      SUGGESTED_QUESTIONS[1],
    );
    expect(answerCacheKey(suggested)).not.toBeNull();
    expect(answerCacheKey(free)).toBeNull();
    expect(answerCacheKey(otherCase)).not.toBe(answerCacheKey(suggested));
  });
});

describe('T6 prompt', () => {
  it('fills the system prompt with rules from rules.v1.json and has a turn template', () => {
    const system = fillPrompt(extractPrompt(answerPrompt), { RULES: ruleFacts() });
    expect(system).toContain('S$6,000');
    expect(system).toContain('2026-04-01');
    expect(extractPrompt(answerPrompt, 'turn')).toContain('{{QUESTION}}');
  });
});

describe('T4 match decision', () => {
  const result = (code: string, score: number): SearchResult => ({
    entry: { code, description: code, table: '4A', bodyParts: [], common: false },
    score,
  });

  it('uses a printed code without searching', () => {
    expect(decideMatch('SB701K', [])).toEqual({ kind: 'printed', code: 'SB701K' });
  });

  it('is sure when the top match leads clearly, so nothing is sent', () => {
    expect(decideMatch(null, [result('SB701K', 3), result('SB800K', 2)])).toEqual({
      kind: 'sure',
      code: 'SB701K',
    });
  });

  it('asks the cloud only on a close call, keeping the local top as fallback', () => {
    const decision = decideMatch(null, [result('SB701K', 3), result('SB800K', 2.9)]);
    expect(decision).toMatchObject({ kind: 'unsure', fallbackCode: 'SB701K' });
  });

  it('accepts only a candidate code from the cloud reply', () => {
    const candidates = [result('SB701K', 3), result('SB800K', 2.9)];
    expect(pickFromReply('{"code": "SB800K"}', candidates)).toBe('SB800K');
    expect(pickFromReply('{"code": "SF836A"}', candidates)).toBeNull();
    expect(pickFromReply('not sure', candidates)).toBeNull();
  });
});
