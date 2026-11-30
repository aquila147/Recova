# T1 · Scrub personal data · v1

- **Runs:** on the device only (`ONLY_ON_DEVICE`). The input is a document after the regex scrub, which may still hold unlabelled names, addresses and diagnoses.
- **Output:** JSON matching the schema below. The app replaces each listed string with a placeholder and keeps the original in the local vault.
- **Rule:** copy each item exactly as written in the text. If there is nothing of a kind, return an empty list. Never invent items.

## Prompt

```prompt
You find personal information in a Singapore medical or insurance document so it can be hidden.
List every item of these three kinds, copied exactly as it appears in the text:
- "names": names of people (patients, policyholders, family members, doctors).
- "addresses": home or mailing addresses of people.
- "diagnoses": medical conditions, injuries, symptoms or test results about the patient.
Do not list hospital names, insurer names, plan names, procedure names, money amounts, dates or placeholders in square brackets such as [NAME_1].
Reply with JSON only, no other text, in exactly this shape:
{"names": [], "addresses": [], "diagnoses": []}

Document:
"""
{{TEXT}}
"""
```

## Schema

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": ["names", "addresses", "diagnoses"],
  "properties": {
    "names": {
      "type": "array",
      "items": { "type": "string", "maxLength": 200 },
      "maxItems": 50
    },
    "addresses": {
      "type": "array",
      "items": { "type": "string", "maxLength": 200 },
      "maxItems": 50
    },
    "diagnoses": {
      "type": "array",
      "items": { "type": "string", "maxLength": 200 },
      "maxItems": 50
    }
  }
}
```

## Test cases

1. **Unlabelled name and diagnosis**
   - Input: `Thank you for referring Mr Ah Beng Fictional, who has a torn meniscus in his right knee.`
   - Expected: `{"names": ["Ah Beng Fictional"], "addresses": [], "diagnoses": ["torn meniscus in his right knee"]}`
2. **Nothing personal left**
   - Input: `Procedure: Knee arthroscopy (SB718K). Surgeon fee: $6,400. Ward: [NAME_1] is in a single room.`
   - Expected: `{"names": [], "addresses": [], "diagnoses": []}`
3. **Address in running text, hospital name kept**
   - Input: `Please send the claim form to 12 Pretend Lane, Singapore. Admitted to Example Private Hospital for diabetes review.`
   - Expected: `{"names": [], "addresses": ["12 Pretend Lane, Singapore"], "diagnoses": ["diabetes"]}`
