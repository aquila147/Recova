/**
 * The one path from the device to the cloud. sendToCloud():
 *   1. validates the payload against the strict allowlist schema (cloudPayloads.ts);
 *   2. re-scans every string for NRIC, phone, email, postcode and policy numbers, and for any
 *      value already in the local personal vault (names, addresses found while scrubbing);
 *   3. records the exact JSON in the privacy receipt, then sends, or logs the block.
 */
import { cloudPayloadSchema, type CloudPayload } from './cloudPayloads';
import type { PrivacyReceipt } from './receipt';
import { detectPersonalData, type PersonalVault } from './regexScrub';

export type GateOutcome<Response> =
  | { status: 'sent'; response: Response; payload: CloudPayload }
  | { status: 'blocked'; reason: string };

export interface PrivacyGate<Response> {
  sendToCloud(payload: unknown): Promise<GateOutcome<Response>>;
}

function collectStrings(value: unknown, into: string[] = []): string[] {
  if (typeof value === 'string') into.push(value);
  else if (Array.isArray(value)) for (const item of value) collectStrings(item, into);
  else if (typeof value === 'object' && value !== null) {
    for (const item of Object.values(value)) collectStrings(item, into);
  }
  return into;
}

function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s-]+/g, ' ')
    .trim();
}

/** Lists what personal data a payload still holds; an empty list means it may leave. */
export function findPersonalDataInPayload(value: unknown, vault: PersonalVault): string[] {
  const problems: string[] = [];
  const knownValues = [...vault.values()]
    .map((finding) => ({ kind: finding.kind, value: normalise(finding.original) }))
    .filter((known) => known.value.length >= 3);
  for (const text of collectStrings(value)) {
    for (const kind of detectPersonalData(text)) problems.push(kind);
    const haystack = normalise(text);
    for (const known of knownValues) {
      if (haystack.includes(known.value)) problems.push(`${known.kind} from your documents`);
    }
  }
  return [...new Set(problems)];
}

function taskName(payload: unknown): string {
  if (typeof payload === 'object' && payload !== null && 'task' in payload) {
    return typeof payload.task === 'string' ? payload.task.slice(0, 40) : 'unknown';
  }
  return 'unknown';
}

export function createPrivacyGate<Response>(options: {
  receipt: PrivacyReceipt;
  vault: () => PersonalVault;
  transport: (payload: CloudPayload) => Promise<Response>;
}): PrivacyGate<Response> {
  const { receipt, vault, transport } = options;

  const block = (payload: unknown, reason: string): GateOutcome<Response> => {
    // Blocked payloads are logged by shape only: they may hold the very data we refused to send.
    receipt.recordCloudCall({
      task: taskName(payload),
      outcome: 'blocked',
      payloadJson: '"[withheld: blocked payloads are not stored]"',
      reason,
    });
    return { status: 'blocked', reason };
  };

  return {
    async sendToCloud(payload) {
      const parsed = cloudPayloadSchema.safeParse(payload);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const where = issue?.path.join('.') ?? '';
        return block(
          payload,
          `Not an allowed cloud payload${where === '' ? '' : ` (${where})`}: ${issue?.message ?? 'invalid'}`,
        );
      }
      const problems = findPersonalDataInPayload(parsed.data, vault());
      if (problems.length > 0) {
        return block(payload, `Personal data found: ${problems.join(', ')}`);
      }
      const payloadJson = JSON.stringify(parsed.data);
      receipt.recordCloudCall({
        task: parsed.data.task,
        outcome: 'sent',
        payloadJson,
        reason: null,
      });
      const response = await transport(parsed.data);
      return { status: 'sent', response, payload: parsed.data };
    },
  };
}
