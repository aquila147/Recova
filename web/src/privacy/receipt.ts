/**
 * The privacy receipt: one timeline of everything Recova did with your documents. On-device
 * steps say what ran and with what (the on-device model, patterns or exact code); every cloud
 * call (sent or blocked) keeps its exact JSON, recorded before anything is sent. Memory only.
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

export type DeviceEngine = 'on-device-model' | 'patterns' | 'exact-code';

export interface DeviceStep {
  id: number;
  at: string;
  task: string;
  label: string;
  detail: string;
  engine: DeviceEngine;
}

export type TimelineItem =
  { kind: 'device'; step: DeviceStep } | { kind: 'cloud'; entry: ReceiptEntry };

export interface ReceiptSummary {
  onDeviceSteps: number;
  cloudCalls: number;
  blockedCalls: number;
  personalFieldsSent: number;
}

export interface PrivacyReceipt {
  recordCloudCall(entry: Omit<ReceiptEntry, 'id' | 'at' | 'bytes'>): ReceiptEntry;
  recordOnDeviceStep(step: Omit<DeviceStep, 'id' | 'at'>): void;
  entries(): readonly ReceiptEntry[];
  timeline(): readonly TimelineItem[];
  summary(): ReceiptSummary;
  /** Changes whenever anything is recorded; for React's useSyncExternalStore. */
  version(): number;
  subscribe(listener: () => void): () => void;
}

export function createPrivacyReceipt(options: {
  now?: () => Date;
  /** Counts personal fields in a sent payload; the gate guarantees zero, this proves it. */
  countPersonalFields: (payloadJson: string) => number;
}): PrivacyReceipt {
  const now = options.now ?? (() => new Date());
  const items: TimelineItem[] = [];
  const listeners = new Set<() => void>();
  let changes = 0;

  const record = (item: TimelineItem) => {
    items.push(item);
    changes += 1;
    for (const listener of listeners) listener();
  };
  const cloudEntries = () => items.flatMap((item) => (item.kind === 'cloud' ? [item.entry] : []));

  return {
    recordCloudCall(entry) {
      const recorded: ReceiptEntry = {
        ...entry,
        id: items.length + 1,
        at: now().toISOString(),
        bytes: new TextEncoder().encode(entry.payloadJson).length,
      };
      record({ kind: 'cloud', entry: recorded });
      return recorded;
    },
    recordOnDeviceStep(step) {
      record({ kind: 'device', step: { ...step, id: items.length + 1, at: now().toISOString() } });
    },
    entries: cloudEntries,
    timeline: () => items,
    summary: () => {
      const cloud = cloudEntries();
      const sent = cloud.filter((entry) => entry.outcome === 'sent');
      return {
        onDeviceSteps: items.length - cloud.length,
        cloudCalls: sent.length,
        blockedCalls: cloud.length - sent.length,
        personalFieldsSent: sent.reduce(
          (total, entry) => total + options.countPersonalFields(entry.payloadJson),
          0,
        ),
      };
    },
    version: () => changes,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
