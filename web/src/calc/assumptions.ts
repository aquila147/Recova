/**
 * How the calculator reads the rules where CPF or MOH leave room for interpretation. Shown in
 * plain English in "How we calculated this" on every result (agreed for this scope).
 */
export const CALCULATION_ASSUMPTIONS: readonly string[] = [
  'Hospital charges and doctor attendance fees count as ward and treatment charges; surgeon and anaesthetist fees count as surgical charges. MediShield Life pro-rates and caps each group separately.',
  'MediShield Life’s daily limit includes the extra S$800 a day it allows for the first two days in hospital.',
  'Your rider’s yearly co-payment cap applies only when your doctor is on the insurer’s panel or the treatment was pre-authorised.',
  'MediSave pays up to its daily hospital limit plus the surgical limit for the procedure’s table, counted as one total rather than line by line.',
  'This is one admission in a fresh policy year: no deductible or co-payment has been used up by earlier claims.',
];
