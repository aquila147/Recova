/**
 * Prompts live in shared/prompts/*.md (versioned, each with its schema and test cases) so every
 * platform uses the same wording. This pulls a fenced block (```prompt by default) out of one.
 */
const FENCE = '```';

export function extractPrompt(markdown: string, block = 'prompt'): string {
  const start =
    markdown.indexOf(`${FENCE}${block}\n`) >= 0
      ? markdown.indexOf(`${FENCE}${block}\n`) + FENCE.length + block.length + 1
      : markdown.indexOf(`${FENCE}${block}\r\n`) >= 0
        ? markdown.indexOf(`${FENCE}${block}\r\n`) + FENCE.length + block.length + 2
        : -1;
  if (start < 0) {
    throw new Error(`Prompt file has no ${FENCE}${block} block.`);
  }
  const end = markdown.indexOf(FENCE, start);
  if (end < 0) {
    throw new Error(`Prompt file's ${FENCE}${block} block is not closed.`);
  }
  return markdown.slice(start, end).replace(/\r?\n$/, '');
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
