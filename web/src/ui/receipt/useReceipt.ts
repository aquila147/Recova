import { useSyncExternalStore } from 'react';
import { privacyReceipt } from '../../privacy/session';

/** The live receipt: re-renders whenever a step or cloud call is recorded. */
export function useReceipt() {
  useSyncExternalStore(
    (listener) => privacyReceipt.subscribe(listener),
    () => privacyReceipt.version(),
  );
  return { timeline: privacyReceipt.timeline(), summary: privacyReceipt.summary() };
}
