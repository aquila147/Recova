# T2 · Read the policy schedule · v1

- **Runs:** on the device only (`ONLY_ON_DEVICE`), on text already scrubbed by T1 (or on a photo, which never leaves the device).
- **Output:** one JSON object with exactly the keys below. Any field the document does not state must be `null`; never a guess. The app also checks every number and date against the text and drops any it cannot find.
- **Long documents:** the app splits them by section and sends one section per prompt; each prompt answers only for its own section.

## Prompt

```prompt
You read Singapore Integrated Shield Plan policy documents. Copy facts from the document only.
Reply with JSON only, with exactly these keys:
- "planName": name of the Integrated Shield Plan, or null.
- "wardEntitlement": the highest ward the plan fully covers: "private" (private hospital), "public-a" (Class A ward in public hospitals) or "public-b1" (Class B1 ward), or null.
- "deductible": the yearly deductible in Singapore dollars as a number, e.g. 3500, or null.
- "coInsuranceRate": the co-insurance as a fraction, e.g. 0.1 for 10%, or null.
- "hasRider": true if a rider is attached, false if the document says there is no rider, or null if it does not say.
- "riderStartDate": the date the rider was bought, started or became effective, as YYYY-MM-DD, or null.
- "outsideEntitlementProRation": the share of the bill paid when staying in a ward above the entitlement, as a fraction, or null.
- "nonPanelWithoutPreAuthProRation": the share of the bill paid for a non-panel doctor without pre-authorisation, as a fraction, or null.
Use null for anything the document does not state. Do not guess. Ignore placeholders in square brackets such as [NAME_1].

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
    "planName",
    "wardEntitlement",
    "deductible",
    "coInsuranceRate",
    "hasRider",
    "riderStartDate",
    "outsideEntitlementProRation",
    "nonPanelWithoutPreAuthProRation"
  ],
  "properties": {
    "planName": { "type": ["string", "null"], "maxLength": 150 },
    "wardEntitlement": { "enum": ["private", "public-a", "public-b1", null] },
    "deductible": { "type": ["number", "null"], "minimum": 0 },
    "coInsuranceRate": {
      "type": ["number", "null"],
      "minimum": 0,
      "maximum": 1
    },
    "hasRider": { "type": ["boolean", "null"] },
    "riderStartDate": { "type": ["string", "null"], "format": "date" },
    "outsideEntitlementProRation": {
      "type": ["number", "null"],
      "minimum": 0,
      "maximum": 1
    },
    "nonPanelWithoutPreAuthProRation": {
      "type": ["number", "null"],
      "minimum": 0,
      "maximum": 1
    }
  }
}
```

## Test cases

1. **Labelled schedule**: `shared/fixtures/extraction/policy-1.txt` → expected values in `shared/fixtures/extraction/expected.json`.
2. **Letter in prose, figures split across lines**: `policy-4.txt` → deductible 3500, co-insurance 0.1, rider effective 2026-04-01, non-panel 0.85.
3. **No rider, ward pro-ration only**: `policy-3.txt` → `hasRider: false`, `riderStartDate: null`, `outsideEntitlementProRation: 0.55`.
