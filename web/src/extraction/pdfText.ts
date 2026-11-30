/**
 * Extracts text from a PDF in the browser with pdf.js. PDFs are never sent to any model: the
 * text goes through the same scrub and on-device reading as pasted text. pdf.js is loaded only
 * when a PDF is chosen, to keep the first page light.
 */
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

interface PositionedText {
  text: string;
  x: number;
  y: number;
}

/** Rebuilds reading order: rows top to bottom (by y), words left to right (by x). */
export function joinIntoLines(items: readonly PositionedText[]): string {
  const rows = new Map<number, PositionedText[]>();
  for (const item of items) {
    if (item.text.trim() === '') continue;
    const rowKey = Math.round(item.y / 3);
    rows.set(rowKey, [...(rows.get(rowKey) ?? []), item]);
  }
  return [...rows.entries()]
    .sort(([top], [bottom]) => bottom - top)
    .map(([, row]) =>
      row
        .sort((left, right) => left.x - right.x)
        .map((item) => item.text)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .join('\n');
}

export async function extractPdfText(file: Blob): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const document = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
    .promise;
  const pages: string[] = [];
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    const items = content.items.flatMap((item) => {
      if (!('str' in item)) return [];
      // pdf.js types the transform matrix loosely; entries 4 and 5 are the x and y offsets.
      const transform = item.transform as readonly number[];
      return [{ text: item.str, x: transform[4] ?? 0, y: transform[5] ?? 0 }];
    });
    pages.push(joinIntoLines(items));
  }
  await document.destroy();
  return pages.join('\n\n');
}
