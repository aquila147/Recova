/**
 * Prompts live in shared/prompts/*.md (versioned, each with its schema and test cases) so every
 * platform uses the same wording. This pulls the ```prompt block out of one of those files.
 */
export function extractPrompt(markdown: string): string {
  const match = /```prompt\r?\n([\s\S]*?)\r?\n```/.exec(markdown);
  if (match?.[1] === undefined) {
    throw new Error('Prompt file has no ```prompt block.');
  }
  return match[1];
}

/** Fills {{NAME}} slots; every slot in the template must be given. */
export function fillPrompt(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (_slot, name: string) => {
    const value = values[name];
    if (value === undefined) {
      throw new Error(`Prompt slot {{${name}}} was not filled.`);
    }
    return value;
  });
}
