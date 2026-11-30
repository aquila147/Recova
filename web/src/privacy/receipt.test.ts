import { describe, expect, it } from 'vitest';
import { createPrivacyReceipt } from './receipt';

describe('privacy receipt timeline', () => {
  it('keeps on-device steps and cloud calls in the order they happened, and counts them', () => {
    const receipt = createPrivacyReceipt({ countPersonalFields: () => 0 });
    receipt.recordOnDeviceStep({
      task: 'T1 scrub',
      label: 'Hid personal details',
      detail: '4 hidden',
      engine: 'patterns',
    });
    receipt.recordCloudCall({
      task: 'fetch-moh-benchmark',
      outcome: 'sent',
      payloadJson: '{"read":"benchmarks/SB701K"}',
      reason: null,
    });
    receipt.recordOnDeviceStep({
      task: 'Calculate',
      label: 'Worked out who pays what',
      detail: '',
      engine: 'exact-code',
    });

    expect(receipt.timeline().map((item) => item.kind)).toEqual(['device', 'cloud', 'device']);
    expect(receipt.summary()).toEqual({
      onDeviceSteps: 2,
      cloudCalls: 1,
      blockedCalls: 0,
      personalFieldsSent: 0,
    });
    expect(receipt.entries()[0]?.bytes).toBe(28);
    expect(receipt.version()).toBe(3);
  });

  it('tells subscribers about every new item', () => {
    const receipt = createPrivacyReceipt({ countPersonalFields: () => 0 });
    let calls = 0;
    const unsubscribe = receipt.subscribe(() => {
      calls += 1;
    });
    receipt.recordOnDeviceStep({ task: 'x', label: 'x', detail: '', engine: 'exact-code' });
    unsubscribe();
    receipt.recordOnDeviceStep({ task: 'y', label: 'y', detail: '', engine: 'exact-code' });
    expect(calls).toBe(1);
  });
});
