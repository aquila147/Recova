# Recova: Devpost description (draft)

**Tagline:** Know what you'll really pay before surgery. Your policy and quote are read on your device and checked against MOH's own figures.

**Live demo:** https://recova-d0036.web.app · **Code:** https://github.com/aquila147/Recova · **Video:** _(add YouTube link)_

**Platforms:** Web and Android

## Inspiration

In Singapore a hospital bill passes through five layers before you pay cash: MediShield Life, an Integrated Shield Plan, often a rider, then MediSave. Each layer has its own deductible, co-insurance, pro-ration, caps and withdrawal limits. Average private hospital bills grew about 13% a year from 2019 to 2024 ([MOH parliamentary reply, 6 May 2026](https://www.moh.gov.sg/newsroom/data-on-private-hospital-bill-increases-that-can-be-attributed-to-doctors--professional-fees-rather-than-facility-fees/)), and the rider rules changed again: riders sold from 1 April 2026 no longer cover the plan deductible, and the co-payment cap rose from S$3,000 to S$6,000. Most people find out what they owe when the final bill arrives. We wanted a patient to see the real number before the operation, without handing their NRIC, diagnosis or policy to anyone.

## What it does

1. **Scan your policy.** Paste, upload a PDF or photograph your Integrated Shield Plan schedule. Gemini Nano reads the plan, ward entitlement, deductible, co-insurance, rider and rider date on your device.
2. **Scan your quote.** The same for the hospital's estimate: procedure, MOH procedure code, ward, fee lines, panel doctor and pre-authorisation.
3. **See the waterfall.** Exact code (not AI) splits the bill into MediShield Life, the Shield plan, the rider, MediSave and cash, with every step of the working and its CPF or MOH source.
4. **Compare options.** The same procedure with a panel doctor and pre-authorisation, and at a public hospital (subsidised and unsubsidised), each with the cash difference.
5. **Benchmark check.** Each fee against MOH's fee benchmark (adjusted for GST): below, within or above, plus MOH's median bill at other hospitals.
6. **Ask questions.** Plain-English answers about your estimate; only anonymous parameters go to the cloud.
7. **Privacy receipt.** Every step that ran on your device, and the exact bytes of everything that left it.

**The promise:** your name, NRIC, diagnosis and policy number never leave your device.

**What does leave it, and only through the privacy gate:** on a close call when matching the procedure, the procedure words and five candidate MOH codes; when you ask a question, your question plus anonymous parameters (ward class, rider design, panel and pre-authorisation flags, procedure code, and figures rounded to S$10); and a read of public MOH benchmarks for the procedure code from Firestore. Each appears in the privacy receipt byte for byte.

## How we built it, and how we use Firebase AI Logic

Recova routes each AI task by how sensitive its input is, not only by whether a model is available. On the web, every call uses the Firebase AI Logic web SDK (`firebase/ai`) with hybrid inference; the Android app is described [below](#android).

| Task                   | Input                           | Inference mode                          | Why                                                                 |
| ---------------------- | ------------------------------- | --------------------------------------- | ------------------------------------------------------------------- |
| T1 Scrub personal data | Raw document text               | `ONLY_ON_DEVICE` (after a regex pass)   | The most sensitive input; never leaves the device                   |
| T2 Read the policy     | Scrubbed text or a photo        | `ONLY_ON_DEVICE`                        | Health and insurance details                                        |
| T3 Read the quote      | Scrubbed text or a photo        | `ONLY_ON_DEVICE`                        | Same                                                                |
| T4 Match the procedure | Procedure words + 5 MOH codes   | `PREFER_IN_CLOUD`, only on a close call | Anonymous; the cloud model is better at fuzzy wording               |
| T6 Answer questions    | Anonymous parameters + question | `ONLY_IN_CLOUD` multi-turn chat         | Chat is not supported on-device; input is anonymous by construction |

There is no T5: explanations of each waterfall line are written by exact code from the calculation and its CPF or MOH sources, so no AI task is needed.

Key files: [`web/src/ai/hybridModel.ts`](https://github.com/aquila147/Recova/blob/main/web/src/ai/hybridModel.ts), [`web/src/ai/tasks/`](https://github.com/aquila147/Recova/tree/main/web/src/ai/tasks), [`web/src/privacy/privacyGate.ts`](https://github.com/aquila147/Recova/blob/main/web/src/privacy/privacyGate.ts).

- **The privacy gate.** Every cloud call goes through one function, `sendToCloud()`. It validates the payload against a strict Zod allowlist (enums, numbers, MOH codes and a capped question, so document text cannot be sent by design), re-scans every string for NRIC, phone, email, postcode, policy numbers and any personal value already found on the device, records the exact JSON in the receipt, and only then sends. In tests, 600 fuzzed questions with hidden personal data were all blocked.
- **Exact maths.** The calculator is deterministic TypeScript on integer cents, driven by `rules.v1.json`, where every rate has a CPF or MOH source and a verified date. It reproduces AIA's worked example exactly (S$200,000 bill, new rider, panel claim: S$9,500 out of pocket).
- **"Null, never a guess".** T2 and T3 return JSON validated with Zod, retried once, and every number, date and code is checked against the document text; a value the document doesn't contain is dropped and the user asked to fill it in.
- **App Check** protects AI Logic (reCAPTCHA Enterprise in production, debug tokens in development). **Anonymous Auth** gives each visitor a user for Firestore rules and the question limit. **Firestore** holds MOH's 2,179 procedure benchmarks and bill data, read-only for clients. **Firebase Hosting** serves the app.

## Why hybrid

The device understands your documents; the cloud reasons about anonymous patterns; exact code does the money. The privacy receipt shows it: a typical run reads _"7 steps on this device · 1 sent to the cloud · 0 personal details shared"_, where the one cloud call is `{"read":"benchmarks/SB701K"}`, a request for public MOH data. The receipt opens from the "Reads on your device" pill as a side panel: a summary line at the top, then a timeline where each step carries a badge saying what ran it (Gemini Nano, pattern matching or exact code, on this device), and each cloud call shows its exact JSON and size.

## Android

A native Kotlin + Jetpack Compose app in [`android/`](https://github.com/aquila147/Recova/tree/main/android), tested on a Honor Magic 7 Pro.

- **Reading the quote with Gemini Nano 4.** It uses `firebase-ai` with `firebase-ai-ondevice` and `InferenceMode.ONLY_ON_DEVICE`, calling `checkStatus`, `download` and `warmUp` at start. Personal details are removed by the same regex patterns as the web before the model sees the text. On the phone, Gemini Nano read **12 of 12 fields** of the sample ACL quote with `inferenceSource` on-device. Key file: [`OnDeviceReader.kt`](https://github.com/aquila147/Recova/blob/main/android/app/src/main/java/sg/recova/app/ai/OnDeviceReader.kt).
- **The same calculator.** It is ported to Kotlin and verified against all 26 shared fixtures to the cent. It shows S$851 for the sample, the same as the web.
- **The same receipt.** _"4 steps on this device · 0 sent to the cloud · 0 personal details shared"._
- **Scope, honestly.** Android reads quotes and uses the sample policy's terms. The web app has the full flow: reading the policy, matching procedures and cloud questions.

## Challenges

- **Small on-device prompts.** Chrome's on-device limit is about 9,216 tokens and single-turn, so documents are split by section, each prompt answers for its own section, and results are merged.
- **Keeping extraction honest.** Small models fill gaps with plausible numbers. Grounding every value against the text, plus nulls and editable fields, kept the output truthful.
- **Rules that changed mid-year.** The rider framework turns on purchase dates; we read MOH's notice carefully (riders sold until 31 March 2026 keep the old design) and let users override it.
- **Licensing public data.** We use MOH's fee benchmarks and bill amounts under the Singapore Open Data Licence, with a visible notice wherever they appear.

## Accomplishments

- **98 of 100 fields** extracted correctly by Gemini Nano in Chrome across 5 fictional policies and 5 fictional quotes (target 90%).
- **Zero personal fields sent** in every test run; the receipt proves it on screen.
- An Android app reading the quote on the phone with Gemini Nano (12 of 12 fields), with the calculator matching the web to the cent.
- Calculator verified against AIA's worked example and 25 more hand-worked cases; 262 automated tests in all.
- Reading, the maths and the benchmarks keep working offline once the page has loaded. Cloud procedure matching (T4, only on close calls) and questions (T6) need a connection, and the app says so.

## Limitations

- Offline, benchmarks cover the 19 sample procedures built into the app; online, the full MOH list of 2,179 procedures comes from Firestore. Median bills are loaded for 7 demo procedures.
- The rule set is simplified: one admission in a fresh policy year, MediSave as one total limit, and insurer-specific plan terms only where the user's own policy states them.
- Singapore Citizens and Permanent Residents only; inpatient and day surgery only.
- Android is a preview: quotes only, the sample policy, no cloud questions.
- Estimates, not advice: Recova never recommends buying, dropping or switching a plan or hospital.

## What's next

More procedures and bill data, insurer-specific plan terms, Chinese, Malay and Tamil, letters to the insurer drafted in the cloud with personal details filled in on the device, iOS with Apple's on-device model, and other countries' price data (for example US Medicare).

## Built with

TypeScript, React, Vite, Kotlin, Jetpack Compose, Zod, Vitest, pdf.js, Lucide; Firebase AI Logic (Gemini Nano in Chrome and on Android, and Gemini 3.5 Flash Lite), Firebase App Check, Firebase Authentication (anonymous), Cloud Firestore, Firebase Hosting; SheetJS for the data import. Built with Claude Code (Anthropic) as the AI coding assistant.

## Disclaimer

Recova is an independent tool. It is not affiliated with or endorsed by MOH, CPF or any insurer. Estimates only; not financial, medical or insurance advice. Source: Ministry of Health, Singapore — fee benchmarks and bill amount information, used under the Singapore Open Data Licence v1.0. Rules verified against CPF and MOH pages on 30 November 2026.
