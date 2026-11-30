/**
 * Turns a model's text reply into validated data. Models wrap JSON in prose or code fences, and
 * small on-device models sometimes return broken JSON, so replies are parsed defensively,
 * checked with Zod, and the prompt is retried once before giving up.
 */
import type { z } from 'zod';
import type { HybridAnswer } from './hybridModel';
import type { InferenceLabel } from './inferenceLabel';

export interface TextModel {
  generate(prompt: string): Promise<HybridAnswer>;
}

export type StructuredResult<T> =
  | { ok: true; data: T; inference: InferenceLabel; attempts: number }
  | { ok: false; reason: string; attempts: number };

/** Finds the JSON object in a reply, tolerating ```json fences and text around it. */
export function parseJsonReply(text: string): unknown {
  const unfenced = text.replace(/```(?:json)?/gi, '');
  const start = unfenced.indexOf('{');
  const end = unfenced.lastIndexOf('}');
  if (start === -1 || end < start) {
    throw new Error('The reply contained no JSON object.');
  }
  return JSON.parse(unfenced.slice(start, end + 1)) as unknown;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function generateStructured<Schema extends z.ZodType>(
  model: TextModel,
  prompt: string,
  schema: Schema,
  options: { requireOnDevice: boolean; retries?: number },
): Promise<StructuredResult<z.infer<Schema>>> {
  const maxAttempts = 1 + (options.retries ?? 1);
  let reason = 'No attempt was made.';
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const answer = await model.generate(prompt);
    // A sensitive task must never accept a cloud answer, even if the SDK were misconfigured.
    if (options.requireOnDevice && answer.inference.location !== 'on-device') {
      return {
        ok: false,
        reason: 'The answer did not come from the on-device model.',
        attempts: attempt,
      };
    }
    try {
      const parsed = schema.safeParse(parseJsonReply(answer.text));
      if (parsed.success) {
        return { ok: true, data: parsed.data, inference: answer.inference, attempts: attempt };
      }
      reason = `The reply did not match the expected shape: ${parsed.error.issues[0]?.message ?? 'unknown issue'}`;
    } catch (error: unknown) {
      reason = errorMessage(error);
    }
  }
  return { ok: false, reason, attempts: maxAttempts };
}
