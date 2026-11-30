import { describe, expect, it } from 'vitest';
import personal from '../../../shared/fixtures/privacy/fake-personal-values.json';
import policyText from '../../../shared/fixtures/privacy/fake-policy-schedule.txt?raw';
import quoteText from '../../../shared/fixtures/privacy/fake-quote.txt?raw';
import type { CloudPayload } from './cloudPayloads';
import { createPrivacyGate, findPersonalDataInPayload } from './privacyGate';
import { createPrivacyReceipt } from './receipt';
import { regexScrub, type PersonalVault } from './regexScrub';

function setup(vault: PersonalVault = new Map()) {
  const receipt = createPrivacyReceipt({
    now: () => new Date('2026-11-30T09:00:00Z'),
    countPersonalFields: (json) => findPersonalDataInPayload(JSON.parse(json), vault).length,
  });
  const sent: CloudPayload[] = [];
  const gate = createPrivacyGate({
    receipt,
    vault: () => vault,
    transport: (payload) => {
      sent.push(payload);
      return Promise.resolve('ok');
    },
  });
  return { gate, receipt, sent };
}

const coverage = {
  wardType: 'private',
  hasIntegratedShieldPlan: true,
  riderDesign: 'legacy',
  panelDoctor: true,
  preAuthorised: false,
} as const;

// The procedure line the app would take from the scrubbed quote.
const policy = regexScrub(policyText);
const quote = regexScrub(quoteText, policy.vault);
const procedureLine = /Procedure: (.+?) \(/.exec(quote.text)?.[1] ?? '';

describe('privacy gate with the fictional fixtures', () => {
  it('sends a T4 payload built from the scrubbed quote, with zero personal fields', async () => {
    const { gate, receipt, sent } = setup(quote.vault);
    const outcome = await gate.sendToCloud({
      task: 'match-procedure',
      procedureWords: procedureLine,
      candidates: [
        {
          code: 'SB701K',
          description:
            'Knee, Ligaments/Meniscus/Cartilage/Bone Combined, MIS ACL Or PCL Reconstruction',
          table: '5C',
        },
        {
          code: 'SB700K',
          description: 'Knee, Arthroscopy, Knee Ligament Reconstruction (1 Or More)',
          table: '5C',
        },
      ],
    });
    expect(outcome.status).toBe('sent');
    expect(sent).toHaveLength(1);
    const json = receipt.entries()[0]?.payloadJson ?? '';
    for (const value of personal.values) expect(json).not.toContain(value);
    expect(receipt.summary()).toEqual({
      onDeviceSteps: 0,
      cloudCalls: 1,
      blockedCalls: 0,
      personalFieldsSent: 0,
    });
  });

  it('records the exact JSON before sending', async () => {
    const { gate, receipt } = setup();
    const payload = {
      task: 'answer-question',
      question: 'Why does my rider not cover the deductible?',
      tospCode: 'SB701K',
      coverage,
      figures: null,
    };
    await gate.sendToCloud(payload);
    expect(receipt.entries()[0]).toMatchObject({
      task: 'answer-question',
      outcome: 'sent',
      payloadJson: JSON.stringify(payload),
      at: '2026-11-30T09:00:00.000Z',
    });
  });
});

describe('privacy gate blocks bad payloads and logs each one', () => {
  const question = (text: string) => ({
    task: 'answer-question',
    question: text,
    tospCode: null,
    coverage,
    figures: null,
  });

  it.each([
    ['an NRIC in the question', question('My NRIC is S9912345A, am I covered?')],
    ['a phone number', question('Call me on 9123 4567 about my bill')],
    ['an email address', question('Email testa.fakename@example.com the answer')],
    ['a postcode', question('I live near Singapore 999999')],
    ['a policy number', question('Policy No: PL20481937, what is my deductible?')],
    [
      'an extra free-text field',
      { ...question('Is this covered?'), documentText: 'the whole policy' },
    ],
    ['an unknown task', { task: 'upload-document', text: 'everything' }],
    ['an over-long question', question('x'.repeat(301))],
    ['a made-up TOSP code', { ...question('Is this covered?'), tospCode: 'NOT-A-CODE' }],
    [
      'a string where a number belongs',
      { task: 'explain-line', stepId: 'cash', amount: 'S9912345A', ruleRefs: [], coverage },
    ],
  ])('blocks %s', async (_label, payload) => {
    const { gate, receipt, sent } = setup();
    const outcome = await gate.sendToCloud(payload);
    expect(outcome.status).toBe('blocked');
    expect(sent).toEqual([]);
    expect(receipt.entries()).toHaveLength(1);
    expect(receipt.entries()[0]?.outcome).toBe('blocked');
    expect(receipt.entries()[0]?.payloadJson).not.toContain('S9912345A');
  });

  it('blocks a name already found in your documents', async () => {
    const { gate } = setup(quote.vault);
    const outcome = await gate.sendToCloud(
      question('Does testa fakename binte example need pre-authorisation?'),
    );
    expect(outcome).toMatchObject({
      status: 'blocked',
      reason: expect.stringMatching(/name from your documents/) as unknown,
    });
  });
});

describe('privacy gate fuzz', () => {
  // Small deterministic generator so failures are reproducible.
  let seed = 20261130;
  const next = (max: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % max;
  };
  const digits = (count: number) => Array.from({ length: count }, () => String(next(10))).join('');
  const pick = <T>(items: readonly T[]): T => items[next(items.length)] as T;
  const generators = [
    () =>
      `${pick(['S', 'T', 'F', 'G', 'M', 's', 't'])}${digits(7)}${pick(['A', 'D', 'J', 'Z', 'k'])}`,
    () =>
      `${pick(['', '+65 ', '+65-', '(+65) '])}${pick(['6', '8', '9', '3'])}${digits(3)}${pick(['', ' ', '-'])}${digits(4)}`,
    () =>
      `${pick(['ali', 'mei.ling', 'r_kumar', 'x'])}${digits(2)}@${pick(['example.com', 'mail.sg', 'test.org'])}`,
    () => `${pick(['Singapore ', 'S(', 'S ', 'postal code '])}${digits(6)}`,
    () =>
      `${pick(['Policy No: ', 'Policy number ', 'Member ID: ', 'Certificate No. '])}${pick(['PL', 'AX', 'IS', ''])}${digits(8)}`,
    () =>
      pick([
        'Testa Fakename Binte Example',
        'TESTA FAKENAME BINTE EXAMPLE',
        'testa  fakename binte example',
      ]),
  ];
  const fillers = [
    'Hi,',
    'is',
    'my bill ok for',
    'what about',
    'please check',
    'thanks',
    'ward A?',
  ];

  it('blocks 600 questions that each hide one piece of personal data', async () => {
    const { gate, receipt, sent } = setup(quote.vault);
    for (let round = 0; round < 600; round += 1) {
      const secret = pick(generators)();
      const text = `${pick(fillers)} ${secret} ${pick(fillers)}`;
      const outcome = await gate.sendToCloud({
        task: 'answer-question',
        question: text,
        tospCode: null,
        coverage,
        figures: null,
      });
      expect(outcome.status, text).toBe('blocked');
    }
    expect(sent).toEqual([]);
    expect(receipt.summary()).toMatchObject({
      cloudCalls: 0,
      blockedCalls: 600,
      personalFieldsSent: 0,
    });
  });
});
