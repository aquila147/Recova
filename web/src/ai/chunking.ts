/**
 * Splits documents so each on-device prompt stays under Chrome's input limit (about 9,216
 * tokens, roughly 4 characters per token, less the prompt itself).
 */
export const MAX_CHUNK_CHARACTERS = 6000;

/** Packs lines into chunks; a single overlong line is cut. No text is lost. */
export function splitIntoChunks(text: string, maxCharacters = MAX_CHUNK_CHARACTERS): string[] {
  const chunks: string[] = [];
  let current = '';
  for (const line of text.split(/\r?\n/)) {
    for (let start = 0; start < Math.max(line.length, 1); start += maxCharacters) {
      const piece = line.slice(start, start + maxCharacters);
      if (current.length + piece.length + 1 > maxCharacters && current !== '') {
        chunks.push(current);
        current = '';
      }
      current = current === '' ? piece : `${current}\n${piece}`;
    }
  }
  if (current.trim() !== '') chunks.push(current);
  return chunks;
}

/**
 * Splits by section (blank lines or heading lines) and packs whole sections into chunks, so a
 * table such as "Estimated charges" is not cut in half between prompts.
 */
export function splitIntoSections(text: string, maxCharacters = MAX_CHUNK_CHARACTERS): string[] {
  const sections = text
    .split(/\r?\n\s*\r?\n|\r?\n(?=[A-Z][A-Z &/-]{3,}\r?\n)/)
    .map((section) => section.trim())
    .filter((section) => section !== '');
  const chunks: string[] = [];
  let current = '';
  for (const section of sections) {
    const pieces =
      section.length > maxCharacters ? splitIntoChunks(section, maxCharacters) : [section];
    for (const piece of pieces) {
      if (current !== '' && current.length + piece.length + 2 > maxCharacters) {
        chunks.push(current);
        current = '';
      }
      current = current === '' ? piece : `${current}\n\n${piece}`;
    }
  }
  if (current !== '') chunks.push(current);
  return chunks;
}
