/**
 * This browser session's privacy state: the receipt everyone records into, and the vault of
 * personal values found while scrubbing (used to prove none of them ever leaves). Memory only;
 * closing the tab forgets both.
 */
import { findPersonalDataInPayload } from './privacyGate';
import { createPrivacyReceipt } from './receipt';
import type { PersonalVault } from './regexScrub';

let vault: PersonalVault = new Map();

export function sessionVault(): PersonalVault {
  return vault;
}

/** Adds what a scrub found, so the gate and the receipt check against it. */
export function rememberVault(found: PersonalVault): void {
  vault = new Map([...vault, ...found]);
}

export const privacyReceipt = createPrivacyReceipt({
  countPersonalFields: (payloadJson) => {
    const payload: unknown = JSON.parse(payloadJson);
    return findPersonalDataInPayload(payload, vault).length;
  },
});
