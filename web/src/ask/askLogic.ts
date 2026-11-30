/**
 * Pure helpers for T6 "Ask about your estimate": what goes into each payload (anonymous
 * parameters only), how answers are finished, the daily question limit and the answer cache.
 */
import type { WaterfallInput } from '../calc/input';
import type { WaterfallResult } from '../calc/waterfall';
import type { CloudPayload } from '../privacy/cloudPayloads';
import { resolveRiderDesign } from '../calc/rider';

export const QUESTION_LIMIT = 300;
export const DAILY_QUESTION_LIMIT = 10;
export const CLOSING_LINE = 'Check with your insurer to confirm.';
const MAX_ANSWER_WORDS = 120;

export const SUGGESTED_QUESTIONS = [
  "Why doesn't my rider cover the deductible?",
  'What would change at a public hospital?',
  'What is pre-authorisation and do I need it?',
] as const;

type AnswerPayload = Extract<CloudPayload, { task: 'answer-question' }>;

/** Dollars rounded to S$10: enough to explain, too coarse to match a real bill. */
function rounded(cents: number): number {
  return Math.round(cents / 1000) * 10;
}

/** Everything a question may carry: anonymous parameters and rounded figures, never text from documents. */
export function buildQuestionPayload(
  input: WaterfallInput,
  result: WaterfallResult,
  tospCode: string,
  question: string,
): AnswerPayload {
  const plan = input.coverage.kind === 'integrated-shield-plan' ? input.coverage : null;
  const rider = plan?.rider ?? null;
  return {
    task: 'answer-question',
    question: question.trim().slice(0, QUESTION_LIMIT),
    tospCode: /^S[A-Z]\d{3}[A-Z]$/.test(tospCode) ? tospCode : null,
    coverage: {
      wardType: input.admission.wardType,
      hasIntegratedShieldPlan: plan !== null,
      riderDesign: rider === null ? 'none' : resolveRiderDesign(rider).design,
      panelDoctor: input.claim.panelDoctor,
      preAuthorised: input.claim.preAuthorised,
    },
    figures: {
      grossBill: rounded(result.grossBill),
      medishieldLife: rounded(result.segments.medishieldLife),
      integratedShieldPlan: rounded(result.segments.integratedShieldPlan),
      rider: rounded(result.segments.rider),
      medisave: rounded(result.segments.medisave),
      cash: rounded(result.segments.cash),
    },
  };
}

/** Plain text, under the word limit at a sentence boundary, ending with the closing line. */
export function finaliseAnswer(text: string): string {
  const plain = text
    .replace(/[*_#`>]+/g, '')
    .replace(/\s+/g, ' ')
    .replace(new RegExp(`\\s*${CLOSING_LINE.replace('.', '\\.')}\\s*$`, 'i'), '')
    .trim();
  const sentences = plain.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) ?? [plain];
  const kept: string[] = [];
  let words = 0;
  for (const sentence of sentences) {
    const count = sentence.trim().split(/\s+/).length;
    if (kept.length > 0 && words + count > MAX_ANSWER_WORDS) break;
    kept.push(sentence.trim());
    words += count;
  }
  return `${kept.join(' ')} ${CLOSING_LINE}`.trim();
}

export interface SimpleStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function today(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** Questions used today by this anonymous user, kept in this browser. */
export function questionsUsed(storage: SimpleStorage, userId: string, now = new Date()): number {
  return Number(storage.getItem(`recova-questions:${userId}:${today(now)}`) ?? '0') || 0;
}

export function recordQuestionUsed(storage: SimpleStorage, userId: string, now = new Date()): void {
  const key = `recova-questions:${userId}:${today(now)}`;
  storage.setItem(key, String(questionsUsed(storage, userId, now) + 1));
}

/** Suggested questions get the same answer for the same parameters, so they are cached. */
export function answerCacheKey(payload: AnswerPayload): string | null {
  const suggestion = SUGGESTED_QUESTIONS.indexOf(
    payload.question as (typeof SUGGESTED_QUESTIONS)[number],
  );
  if (suggestion === -1) return null;
  const parameters = [payload.tospCode, payload.coverage, payload.figures];
  return `recova-answer-v1:${String(suggestion)}:${JSON.stringify(parameters)}`;
}
