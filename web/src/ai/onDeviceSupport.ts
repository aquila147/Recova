/** Whether this browser exposes Chrome's Prompt API at all (desktop Chrome with the flag on). */
export function hasPromptApi(): boolean {
  return 'LanguageModel' in globalThis;
}

interface LanguageModelAvailability {
  availability(options: { expectedInputs: { type: string }[] }): Promise<string>;
}

function isLanguageModel(value: unknown): value is LanguageModelAvailability {
  return (
    typeof value === 'object' &&
    value !== null &&
    'availability' in value &&
    typeof value.availability === 'function'
  );
}

/** Whether the on-device model can read photos here ("downloadable" counts: it can be fetched). */
export async function supportsImageInput(): Promise<boolean> {
  const languageModel: unknown = Reflect.get(globalThis, 'LanguageModel');
  if (!isLanguageModel(languageModel)) return false;
  try {
    const availability = await languageModel.availability({
      expectedInputs: [{ type: 'text' }, { type: 'image' }],
    });
    return availability !== 'unavailable';
  } catch (error: unknown) {
    console.warn('Could not check on-device image support', error);
    return false;
  }
}
