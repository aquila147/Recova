/** Turns on-device model failures into a plain sentence for the person using the app. */
export function describeOnDeviceError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/api-not-enabled|not available|unavailable/i.test(message)) {
    return "Chrome's built-in AI is not available in this browser";
  }
  if (/download/i.test(message)) {
    return 'The on-device model has not finished downloading';
  }
  if (/busy|quota|too many/i.test(message)) {
    return 'The on-device model is busy';
  }
  return `The on-device model stopped with an error (${message})`;
}
