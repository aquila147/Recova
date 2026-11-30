import policyPrompt from '../../../shared/prompts/t2-read-policy.v1.md?raw';
import quotePrompt from '../../../shared/prompts/t3-read-quote.v1.md?raw';
import { extractPrompt } from '../ai/promptFile';
import type { DocumentReader } from './extractDocument';
import { POLICY_FIELDS, QUOTE_FIELDS } from './fields';
import { prefillPolicy, prefillQuote } from './regexPrefill';

/** T2: Integrated Shield Plan policy schedule. */
export const POLICY_READER: DocumentReader = {
  fields: POLICY_FIELDS,
  promptTemplate: extractPrompt(policyPrompt),
  prefill: prefillPolicy,
};

/** T3: hospital bill estimate. */
export const QUOTE_READER: DocumentReader = {
  fields: QUOTE_FIELDS,
  promptTemplate: extractPrompt(quotePrompt),
  prefill: prefillQuote,
};
