/**
 * T4 decision: when is the on-device search sure enough? If the quote printed a TOSP code, or
 * the best local match clearly beats the next one, nothing goes to the cloud. Only a close call
 * sends the procedure words and the five candidate codes to the cloud model to choose.
 */
import type { SearchResult } from '../data/tospSearch';

/**
 * The runner-up must score at least this far below the top match for the match to be sure.
 * Everyday wording ("knee keyhole ligament repair") often puts two codes within a quarter of
 * each other; those close calls go to the cloud, which sees only the words and five codes.
 */
const CLEAR_LEAD = 0.25;

export type MatchDecision =
  | { kind: 'printed'; code: string }
  | { kind: 'sure'; code: string }
  | { kind: 'unsure'; fallbackCode: string; candidates: SearchResult[] }
  | { kind: 'none' };

export function decideMatch(
  printedCode: string | null,
  results: readonly SearchResult[],
): MatchDecision {
  if (printedCode !== null && /^S[A-Z]\d{3}[A-Z]$/.test(printedCode)) {
    return { kind: 'printed', code: printedCode };
  }
  const [top, second] = results;
  if (top === undefined) return { kind: 'none' };
  if (second === undefined || second.score < top.score * (1 - CLEAR_LEAD)) {
    return { kind: 'sure', code: top.entry.code };
  }
  return { kind: 'unsure', fallbackCode: top.entry.code, candidates: results.slice(0, 5) };
}

/** Accepts the cloud's choice only if it is one of the candidates it was given. */
export function pickFromReply(
  replyText: string,
  candidates: readonly SearchResult[],
): string | null {
  const code =
    /"code"\s*:\s*"(S[A-Z]\d{3}[A-Z])"/.exec(replyText)?.[1] ??
    /\b(S[A-Z]\d{3}[A-Z])\b/.exec(replyText)?.[1];
  return code !== undefined && candidates.some((candidate) => candidate.entry.code === code)
    ? code
    : null;
}
