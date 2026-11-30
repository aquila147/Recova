/**
 * The privacy receipt: every cloud call (sent or blocked) with the exact JSON, recorded before
 * anything is sent, plus a count of steps that stayed on the device. Kept in memory only.
 */

export interface ReceiptEntry {
  id: number;
  at: string;
  task: string;
  outcome: 'sent' | 'blocked';
  /** The exact bytes that were (or would have been) sent. */
  payloadJson: string;
  bytes: number;
  reason: string | null;
}

export interface ReceiptSummary {
  onDeviceSteps: number;
  cloudCalls: number;
  blockedCalls: number;
  personalFieldsSent: number;
}

export interface PrivacyReceipt {
  recordCloudCall(entry: Omit<ReceiptEntry, 'id' | 'at' | 'bytes'>): ReceiptEntry;
  recordOnDeviceStep(task: string): void;
  entries(): readonly ReceiptEntry[];
  summary(): ReceiptSummary;
  subscribe(listener: () => void): () => void;
}

export function createPrivacyReceipt(options: {
  now?: () => Date;
  /** Counts personal fields in a sent payload; the gate guarantees zero, this proves it. */
  countPersonalFields: (payloadJson: string) => number;
}): PrivacyReceipt {
  const now = options.now ?? (() => new Date());
  const log: ReceiptEntry[] = [];
  const listeners = new Set<() => void>();
  let onDeviceSteps = 0;

  const notify = () => {
    for (const listener of listeners) listener();
  };

  return {
    recordCloudCall(entry) {
      const recorded: ReceiptEntry = {
        ...entry,
        id: log.length + 1,
        at: now().toISOString(),
        bytes: new TextEncoder().encode(entry.payloadJson).length,
      };
      log.push(recorded);
      notify();
      return recorded;
    },
    recordOnDeviceStep() {
      onDeviceSteps += 1;
      notify();
    },
    entries: () => log,
    summary: () => {
      const sent = log.filter((entry) => entry.outcome === 'sent');
      return {
        onDeviceSteps,
        cloudCalls: sent.length,
        blockedCalls: log.length - sent.length,
        personalFieldsSent: sent.reduce(
          (total, entry) => total + options.countPersonalFields(entry.payloadJson),
          0,
        ),
      };
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
