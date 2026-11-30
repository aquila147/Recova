/**
 * T1: the full scrub. Regex first (always), then the on-device model finds unlabelled names,
 * addresses and diagnoses. The model runs ONLY_ON_DEVICE; if there is none, the result says
 * "regex-only" so the app warns the user and asks consent before any cloud step.
 */
import { z } from 'zod';
import { extractPrompt, fillPrompt } from '../ai/promptFile';
import { generateStructured, type TextModel } from '../ai/structuredOutput';
import type { InferenceLabel } from '../ai/inferenceLabel';
import promptMarkdown from '../../../shared/prompts/t1-scrub-personal-data.v1.md?raw';
import {
  regexScrub,
  VaultBuilder,
  type PersonalDataFinding,
  type PersonalDataKind,
  type PersonalVault,
} from './regexScrub';

const PROMPT_TEMPLATE = extractPrompt(promptMarkdown);

/** Keeps each prompt well under Chrome's on-device input limit (about 9,216 tokens). */
export const MAX_CHUNK_CHARACTERS = 6000;

const spanList = z.array(z.string().max(200)).max(50);
export const t1ResponseSchema = z.strictObject({
  names: spanList,
  addresses: spanList,
  diagnoses: spanList,
});

export type OnDeviceScrubResult =
  | {
      status: 'scrubbed';
      text: string;
      findings: PersonalDataFinding[];
      vault: PersonalVault;
      inference: InferenceLabel;
    }
  | {
      status: 'regex-only';
      text: string;
      findings: PersonalDataFinding[];
      vault: PersonalVault;
      /** Shown to the user, who must consent before any cloud step. */
      reason: string;
    };

/** Splits on line breaks so no chunk exceeds the limit (a single overlong line is cut). */
export function splitIntoChunks(text: string, maxCharacters = MAX_CHUNK_CHARACTERS): string[] {
  const chunks: string[] = [];
  let current = '';
  for (const line of text.split(/\r?\n/)) {
    for (let start = 0; start < Math.max(line.length, 1); start += maxCharacters) {
      const piece = line.slice(start, start + maxCharacters);
      if (current.length + piece.length + 1 > maxCharacters && current !== '') {
        chunks.push(current);
        current = '';
      }
      current = current === '' ? piece : `${current}\n${piece}`;
    }
  }
  if (current.trim() !== '') chunks.push(current);
  return chunks;
}

const KIND_BY_FIELD: Record<keyof z.infer<typeof t1ResponseSchema>, PersonalDataKind> = {
  names: 'name',
  addresses: 'address',
  diagnoses: 'diagnosis',
};

function replaceAll(text: string, search: string, replacement: string): string {
  return text.split(search).join(replacement);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function scrubPersonalData(
  rawText: string,
  model: TextModel | null,
  existing?: PersonalVault,
): Promise<OnDeviceScrubResult> {
  const regex = regexScrub(rawText, existing);
  const regexOnly = (reason: string): OnDeviceScrubResult => ({
    status: 'regex-only',
    text: regex.text,
    findings: regex.findings,
    vault: regex.vault,
    reason,
  });
  if (model === null) {
    return regexOnly('This browser has no on-device model, so only pattern-based scrubbing ran.');
  }

  const builder = new VaultBuilder(regex.vault);
  let text = regex.text;
  let inference: InferenceLabel | null = null;

  for (const chunk of splitIntoChunks(regex.text)) {
    let result;
    try {
      result = await generateStructured(
        model,
        fillPrompt(PROMPT_TEMPLATE, { TEXT: chunk }),
        t1ResponseSchema,
        {
          requireOnDevice: true,
        },
      );
    } catch (error: unknown) {
      return regexOnly(`The on-device model could not run: ${errorMessage(error)}`);
    }
    if (!result.ok) {
      return regexOnly(`The on-device scrub gave no usable answer: ${result.reason}`);
    }
    inference = result.inference;
    for (const [field, kind] of Object.entries(KIND_BY_FIELD) as [
      keyof typeof KIND_BY_FIELD,
      PersonalDataKind,
    ][]) {
      for (const span of result.data[field]) {
        const value = span.trim();
        // Only accept text the model copied from this chunk; ignore invented or bracketed items.
        if (value.length < 2 || value.includes('[') || !chunk.includes(value)) continue;
        text = replaceAll(text, value, builder.placeholderFor(kind, value));
      }
    }
  }

  if (inference === null) {
    return regexOnly(
      'The document was empty, so there was nothing for the on-device model to read.',
    );
  }
  return {
    status: 'scrubbed',
    text,
    findings: builder.findings,
    vault: builder.vault(),
    inference,
  };
}
