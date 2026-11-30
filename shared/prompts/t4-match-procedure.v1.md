# T4 · Match the procedure to its MOH code · v1

- **Runs:** in the cloud (`PREFER_IN_CLOUD`), and only when the on-device search is unsure (its top two candidates score within 25% of each other) and the quote printed no TOSP code. Offline, the local top match is used.
- **Sent:** only the procedure words from the scrubbed quote and the 5 candidate codes with MOH's own descriptions, through `privacyGate.sendToCloud()` (task `match-procedure`). Nothing else from the documents.
- **Output:** `{"code": "<one of the candidate codes>"}`. Any other answer is ignored and the local top match is kept.

## Prompt

```prompt
You match how a patient describes an operation to Singapore MOH's Table of Surgical Procedures (TOSP).
Choose the single candidate that best fits the procedure words. If none fits well, choose the closest.
Reply with JSON only, exactly: {"code": "<one candidate code>"}

Procedure words: {{WORDS}}

Candidates:
{{CANDIDATES}}
```

## Schema

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": ["code"],
  "properties": {
    "code": { "type": "string", "pattern": "^S[A-Z]\\d{3}[A-Z]$" }
  }
}
```

## Test cases

1. **Words:** `knee keyhole ligament repair` with candidates SB703K, SB800K, SB700K, SB801K, SB701K → `SB700K` or `SB701K` (both are knee ligament reconstructions; the words do not say ACL). On 2026-11-30 the live model chose SB700K.
2. **Words:** `piles surgery` with candidates SF836A, SF837A, SF721A, SF838A, SF835A → `{"code": "SF836A"}`.
3. **Words:** `camera into colon, polyp taken out` with candidates SF702C, SF704C, SF703C, SF706C, SF715C → `{"code": "SF704C"}`.
