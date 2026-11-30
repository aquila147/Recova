# T3 · Read the hospital quote · v1

- **Runs:** on the device only (`ONLY_ON_DEVICE`), on text already scrubbed by T1 (or on a photo, which never leaves the device).
- **Output:** one JSON object with exactly the keys below. Any field the quote does not state must be `null`; never a guess. The app checks every amount, code and length of stay against the text and drops any it cannot find.
- **Long documents:** split by section, one section per prompt.

## Prompt

```prompt
You read Singapore hospital bill estimates (quotes). Copy facts from the document only.
Reply with JSON only, with exactly these keys:
- "procedure": the name of the operation as written, without any code, or null.
- "tospCode": the MOH TOSP procedure code if printed, like "SB701K", or null.
- "hospitalName": the name of the hospital or clinic, or null.
- "wardType": one of "private" (private hospital ward), "public-a", "public-b1", "public-b2plus", "public-b2", "public-c" (public hospital ward classes), "day-private" (day surgery at a private hospital or clinic), "day-public-unsubsidised", "day-public-subsidised", or null.
- "lengthOfStayDays": expected days in hospital as a whole number (1 for day surgery), or null.
- "hospitalCharges": hospital charges in dollars (room, theatre, implants, medicines), or null.
- "surgeonFee": the surgeon's fee in dollars, or null.
- "anaesthetistFee": the anaesthetist's fee in dollars, or null.
- "attendanceFee": the doctor's inpatient attendance fees in dollars, or null.
- "totalEstimate": the estimated total in dollars, or null.
- "panelDoctor": true if the doctor is on the insurer's panel, false if the quote says non-panel, or null.
- "preAuthorised": true if pre-authorisation or a letter of guarantee was obtained, false if the quote says it was not, or null.
Write amounts as plain numbers, e.g. 16200. Use null for anything the quote does not state. Do not guess. Ignore placeholders in square brackets such as [NAME_1].

Document:
"""
{{TEXT}}
"""
```

## Schema

```json
{
  "type": "object",
  "required": [
    "procedure",
    "tospCode",
    "hospitalName",
    "wardType",
    "lengthOfStayDays",
    "hospitalCharges",
    "surgeonFee",
    "anaesthetistFee",
    "attendanceFee",
    "totalEstimate",
    "panelDoctor",
    "preAuthorised"
  ],
  "properties": {
    "procedure": { "type": ["string", "null"], "maxLength": 150 },
    "tospCode": {
      "type": ["string", "null"],
      "pattern": "^S[A-Z]\\d{3}[A-Z]$"
    },
    "hospitalName": { "type": ["string", "null"], "maxLength": 150 },
    "wardType": {
      "enum": [
        "private",
        "public-a",
        "public-b1",
        "public-b2plus",
        "public-b2",
        "public-c",
        "day-private",
        "day-public-unsubsidised",
        "day-public-subsidised",
        null
      ]
    },
    "lengthOfStayDays": { "type": ["integer", "null"], "minimum": 0 },
    "hospitalCharges": { "type": ["number", "null"], "minimum": 0 },
    "surgeonFee": { "type": ["number", "null"], "minimum": 0 },
    "anaesthetistFee": { "type": ["number", "null"], "minimum": 0 },
    "attendanceFee": { "type": ["number", "null"], "minimum": 0 },
    "totalEstimate": { "type": ["number", "null"], "minimum": 0 },
    "panelDoctor": { "type": ["boolean", "null"] },
    "preAuthorised": { "type": ["boolean", "null"] }
  }
}
```

## Test cases

1. **Demo ACL quote, private, panel and pre-authorised**: `shared/fixtures/extraction/quote-1.txt` → values in `expected.json`.
2. **Dotted leaders, no attendance fee, panel not stated**: `quote-2.txt` → `attendanceFee: null`, `panelDoctor: null`, `preAuthorised: null`.
3. **Private day surgery, non-panel, not pre-authorised**: `quote-3.txt` → `wardType: "day-private"`, `panelDoctor: false`, `preAuthorised: false`.
