import type { ImageInput } from './extractDocument';

/** Reads a chosen photo as base64 for the on-device model; only JPEG and PNG are supported. */
export async function readImageFile(file: File): Promise<ImageInput | null> {
  if (file.type !== 'image/jpeg' && file.type !== 'image/png') return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return { mimeType: file.type, base64: btoa(binary) };
}
