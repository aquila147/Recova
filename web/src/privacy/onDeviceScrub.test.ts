import { describe, expect, it } from 'vitest';
import type { HybridAnswer } from '../ai/hybridModel';
import type { TextModel } from '../ai/structuredOutput';
import { splitIntoChunks } from '../ai/chunking';
import { scrubPersonalData } from './onDeviceScrub';

const ON_DEVICE = { location: 'on-device', modelName: 'Gemini Nano (Chrome built-in)' } as const;
const CLOUD = { location: 'cloud', modelName: 'gemini-3.5-flash-lite' } as const;

function scriptedModel(replies: readonly HybridAnswer[]): TextModel & { prompts: string[] } {
  const prompts: string[] = [];
  let call = 0;
  return {
    prompts,
    generate(prompt) {
      prompts.push(prompt);
      const reply = replies[Math.min(call, replies.length - 1)];
      call += 1;
      return reply === undefined ? Promise.reject(new Error('no reply')) : Promise.resolve(reply);
    },
  };
}

const LETTER =
  'Thank you for seeing Mr Ah Beng Fictional, NRIC S1234567D, who has a torn meniscus in his right knee.';

describe('scrubPersonalData (T1)', () => {
  it('hides unlabelled names and diagnoses the on-device model finds', async () => {
    const model = scriptedModel([
      {
        text: '```json\n{"names":["Ah Beng Fictional"],"addresses":[],"diagnoses":["torn meniscus in his right knee"]}\n```',
        inference: ON_DEVICE,
      },
    ]);
    const result = await scrubPersonalData(LETTER, model);
    expect(result.status).toBe('scrubbed');
    expect(result.text).toBe(
      'Thank you for seeing Mr [NAME_1], NRIC [NRIC_1], who has a [DIAGNOSIS_1].',
    );
    // The model only ever saw the regex-scrubbed text.
    expect(model.prompts[0]).not.toContain('S1234567D');
  });

  it('ignores items the model invented rather than copied', async () => {
    const model = scriptedModel([
      { text: '{"names":["Someone Else"],"addresses":[],"diagnoses":[]}', inference: ON_DEVICE },
    ]);
    const result = await scrubPersonalData(LETTER, model);
    expect(result.text).toContain('Ah Beng Fictional');
    expect(result.text).not.toContain('Someone Else');
  });

  it('never hides an MOH procedure code, even if the model lists it', async () => {
    const model = scriptedModel([
      {
        text: '{"names":["SB701K"],"addresses":[],"diagnoses":["ACL reconstruction (SB701K)"]}',
        inference: ON_DEVICE,
      },
    ]);
    const result = await scrubPersonalData('Procedure: ACL reconstruction (SB701K)', model);
    expect(result.text).toBe('Procedure: ACL reconstruction (SB701K)');
  });

  it('retries once after an invalid reply', async () => {
    const model = scriptedModel([
      { text: 'Sure! Here are the names: Ah Beng', inference: ON_DEVICE },
      {
        text: '{"names":["Ah Beng Fictional"],"addresses":[],"diagnoses":[]}',
        inference: ON_DEVICE,
      },
    ]);
    const result = await scrubPersonalData(LETTER, model);
    expect(model.prompts).toHaveLength(2);
    expect(result.text).toContain('[NAME_1]');
  });

  it('falls back to regex only, with a reason, after two invalid replies', async () => {
    const model = scriptedModel([{ text: 'no json here', inference: ON_DEVICE }]);
    const result = await scrubPersonalData(LETTER, model);
    expect(result.status).toBe('regex-only');
    expect(result.text).toContain('[NRIC_1]');
    if (result.status === 'regex-only') expect(result.reason).toMatch(/no usable answer/);
  });

  it('refuses an answer that came from the cloud', async () => {
    const model = scriptedModel([
      { text: '{"names":["Ah Beng Fictional"],"addresses":[],"diagnoses":[]}', inference: CLOUD },
    ]);
    const result = await scrubPersonalData(LETTER, model);
    expect(result.status).toBe('regex-only');
    if (result.status === 'regex-only') expect(result.reason).toMatch(/on-device/);
  });

  it('says why when there is no on-device model, so the app can ask consent', async () => {
    const result = await scrubPersonalData(LETTER, null);
    expect(result.status).toBe('regex-only');
    expect(result.text).toContain('[NRIC_1]');
    if (result.status === 'regex-only') expect(result.reason).toMatch(/no on-device model/);
  });

  it('reports a model that throws (for example, model not downloaded)', async () => {
    const model: TextModel = {
      generate: () =>
        Promise.reject(new Error('AI: Local LanguageModel API not available (AI/api-not-enabled)')),
    };
    const result = await scrubPersonalData(LETTER, model);
    expect(result.status).toBe('regex-only');
    if (result.status === 'regex-only')
      expect(result.reason).toMatch(/built-in AI is not available/);
  });
});

describe('splitIntoChunks', () => {
  it('keeps every chunk under the limit without losing text', () => {
    const text = Array.from(
      { length: 200 },
      (_, line) => `Line ${String(line)} ${'x'.repeat(70)}`,
    ).join('\n');
    const chunks = splitIntoChunks(text, 1000);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 1000)).toBe(true);
    expect(chunks.join('\n')).toBe(text);
  });
});
