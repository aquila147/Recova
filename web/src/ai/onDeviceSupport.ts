/** Whether this browser exposes Chrome's Prompt API at all (desktop Chrome with the flag on). */
export function hasPromptApi(): boolean {
  return 'LanguageModel' in globalThis;
}
