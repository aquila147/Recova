# Recova: Build Handover

Nov 29, 2026 · @seamus

## The product

**Pitch:** Know what you'll really pay before surgery. Your insurance policy and hospital quote are read privately on your phone and checked against MOH's own fee benchmarks.

**Problem.** In Singapore, a hospital bill passes through MediShield Life, an Integrated Shield Plan (IP), possibly a rider, then MediSave, before you pay cash. Each layer has its own deductibles, co-insurance, pro-ration, caps and withdrawal limits. The rules changed again on 1 April 2026: new riders no longer cover the IP deductible, and the co-payment cap rose from $3,000 to $6,000. Most people find out what they owe only when the final bill arrives.

**User.** A Singapore Citizen aged 21 to 65 facing a planned surgery, deciding between a private and a public hospital, holding an IP and maybe a rider, and unsure what they'll pay. Secondary user: a family member managing a parent's care.

**What it does**

1. **Scan your policy.** Photograph or upload your IP policy schedule. On the device, the app extracts plan tier, ward entitlement, deductible, co-insurance, rider type and rider start date.
2. **Scan your quote.** Photograph the hospital's estimate. On the device, it extracts the procedure, the hospital, ward type and fee lines.
3. **See the waterfall.** Exact code (not AI) splits the bill into MediShield Life, IP, rider, MediSave and cash.
4. **Compare options.** Same procedure at a public hospital, with a panel doctor, or with pre-authorisation, each with its cash difference.
5. **Benchmark check.** Each fee is compared with MOH fee benchmarks and published median bills for that procedure.
6. **Ask questions.** Plain-English answers, with only anonymous terms sent to the cloud.
7. **Privacy receipt.** Shows exactly what left the device, byte for byte.

**Core promise:** your name, NRIC, diagnosis and policy number never leave your phone.

## How each judging criterion is won

Scoring: a pass/fail check that every required item is present, then four equally weighted criteria scored 1 to 5 and averaged. The Grand Prize goes to the top average across all platforms; one submission can also win one platform prize.

| Criterion | What we build | Proof the judges see |
| --- | --- | --- |
| Technological implementation (hybrid use) | Privacy-aware routing: each AI task picks its inference mode by how sensitive its input is. Sensitive steps run only on the device; anonymous steps may use the cloud. Remote Config holds the rules; App Check protects the cloud model. | A live "On-device / Cloud" badge on every AI step; airplane mode mid-demo; the privacy receipt; a README link to the exact Firebase AI Logic calls. |
| Design and completeness | One polished flow, end to end, on two platforms sharing one backend. Empty, loading, error and offline states all designed. | The video runs scan, waterfall, compare and ask without a cut; the hosted web app works for any judge. |
| Potential impact | A real Singapore problem with official data: private bills grew about 13% a year from 2019 to 2024, and rider rules changed on 1 April 2026. | A concrete case on screen: the cash difference between non-panel and panel, or private and public, for the same procedure. |
| Quality and originality of the idea | "The cloud never sees your document, only its shape." Exact code does the money maths; AI only reads and explains. | The privacy receipt shows a few lines of anonymous JSON; the architecture slide explains the split in one picture. |

**Multi-platform:** Web first (submitted on its own if needed), then iOS, then Android only if a supported phone is found. Multi-platform apps get strong consideration for the Grand Prize, but only claim a platform the video shows running.

## Scope and platforms

Build and submit the web app first, then add iOS, then Android only if a supported phone turns up. All platforms share one Firebase project, one rules file and one dataset. The web app is also an installable PWA, so it runs in any phone browser in a privacy-safe fallback mode.

**In scope**

- Singapore Citizens and Permanent Residents; inpatient and day surgery.
- Private hospital (single-bed ward) versus public hospital (subsidised and unsubsidised wards).
- IP with or without a rider; legacy riders (bought before 1 April 2026) and new riders.
- Panel versus non-panel doctor; with versus without pre-authorisation.
- MediSave withdrawal limits for inpatient days and surgery.
- English only.

**Out of scope (say so in the app)**

- Foreigners, outpatient and chronic care, maternity packages, emergency admissions, CareShield, employer insurance.
- Insurer-specific quirks beyond the parameters read from the user's own policy.
- Any recommendation to buy, drop or switch an insurance product.

| Order | Platform | Role | What you need |
| --- | --- | --- | --- |
| 1 | Web (desktop Chrome) | Primary, hosted for judges; full hybrid flow with Gemini Nano | Desktop Chrome 139+ with the Prompt API flag on |
| 1 | Web on phones (PWA) | Same app in any phone browser. On-device reading isn't available there, so it uses manual entry plus the calculator, benchmarks and chat, and says why | Any phone; your iPhone 14 works for testing |
| 2 | iOS (native) | Camera scan, Apple Vision OCR, Apple Foundation Models on-device; same flow | iPhone 15 Pro or newer with Apple Intelligence on; a Mac with Xcode; an Apple ID |
| 3 | Android (native) | Only if a supported phone is found | A phone on the [Gemini Nano supported list](https://developers.google.com/ml-kit/genai#prompt-device) |

Open question: can you get an iPhone 15 Pro or newer and a Mac before Tue Dec 1, 6:00 AM? If not, submit as Web only; don't claim a platform the video can't show properly.

## Architecture

```mermaid
flowchart TB
  subgraph Device["Your phone or browser (documents and personal data never leave)"]
    A[Capture: policy and quote] --> B[Scrub: regex + on-device AI] --> C[Read on-device: Gemini Nano / Apple model to JSON] --> D[Calculate: exact code, no AI]
  end
  Device -->|anonymous terms only| G[Privacy gate: allowlist schema, logs receipt]
  G -->|checked JSON| Cloud
  subgraph Cloud["Firebase cloud (sees only anonymous terms)"]
    E[Gemini via AI Logic: match, answer, draft]
    F[Firestore: MOH benchmarks, read-only]
    R[Remote Config: CPF/MOH rules]
    K[App Check + Anonymous Auth]
  end
  Cloud -->|rules + benchmarks, cached offline| Device
```

Everything that touches a document happens on the device; the only path to the cloud runs through the privacy gate, and the cloud sends back only public rules and benchmarks.

## Hybrid AI design

The key idea is **privacy-aware routing**: each task chooses its inference mode by how sensitive its input is, not just by whether a model is available. That is the technical point to stress in the video and the write-up.

| Task | Input | Runs | Mode | If no on-device model |
| --- | --- | --- | --- | --- |
| T1 Scrub personal data | Raw OCR text | Code + device | Regex first, then `ONLY_ON_DEVICE` for names, addresses, diagnoses | Regex only; warn the user and ask consent before any cloud step |
| T2 Read the policy | Scrubbed policy text or the photo | Device | `ONLY_ON_DEVICE`, JSON output | Manual entry form, pre-filled by regex |
| T3 Read the quote | Scrubbed quote text or the photo | Device | `ONLY_ON_DEVICE`, JSON output | Manual entry form |
| T4 Match the procedure to its MOH code | Procedure words only | Code, then cloud | Local fuzzy search picks the top 5; `PREFER_IN_CLOUD` chooses one | On-device picks from the same top 5 |
| T5 Explain each waterfall line | Numbers and rule names | Device | `PREFER_ON_DEVICE`, under 200 words | Cloud, since the input is anonymous |
| T6 Answer questions | Anonymous parameters + rules + question | Cloud | `ONLY_IN_CLOUD` (multi-turn chat isn't supported on-device) | Same |
| T7 Draft a letter to the insurer or hospital | Anonymous parameters | Cloud, then device | Cloud writes with placeholders like \[NAME\] and \[POLICY\_NO\]; the device fills them in locally | On-device drafts a shorter version |

**The privacy gate.** Every cloud call goes through one function, `sendToCloud(payload)`, which:

1. Validates the payload against a strict schema (Zod) that allows only enums, numbers, MOH codes and a capped question string. Free-text document fields are impossible by design.
2. Re-runs the regex scrub on any string and blocks the call if it finds an NRIC, phone number, email, postcode or policy number.
3. Records the exact payload in the privacy receipt before sending.

**Platform limits to design around**

- On-device is single-turn only, so each task is one self-contained prompt. Create a fresh session per request on iOS, where sessions keep history.
- Input limits: web 9,216 tokens; Android about 4,000; iOS 4,096. Split long policies by page or section.
- Android output should stay under about 256 tokens, so T2 and T3 return compact JSON, one section at a time.
- Images: web accepts JPEG/PNG inline; Android one Bitmap; iOS text only, so run Apple Vision OCR first.
- PDFs: never sent to on-device models; extract text with pdf.js (web) or PdfRenderer plus ML Kit text recognition (Android).
- Every response reports whether it ran on-device or in the cloud. Show it as a badge on every AI output.
- Web: call `model.initializeDeviceModel()` on the first button click and show download progress.
- Android: call `checkStatus()` and `download()` at app start, then `warmUp()`; handle `BUSY` with exponential backoff.

**Prompts.** Keep them in `/shared/prompts/*.md`, versioned, each with its JSON schema and 3 test cases. T2 and T3 must return `null` for any field not found, never a guess.

## Cost calculator

The money maths is plain TypeScript (ported to Kotlin and Swift), never AI. Every number on screen comes from this engine, with each step shown. All rates, caps and limits live in Remote Config under a versioned `rules` object, with a bundled default copy for offline use.

**Order of payment for one admission**

1. **Gross bill** = hospital charges + surgeon + anaesthetist + attendance fees (from the quote, or the MOH median if the quote is missing a line).
2. **MediShield Life claimable** = each charge type × its pro-ration factor, capped at MediShield Life claim limits.
3. **IP claimable** (replaces step 2 when the user has an IP) = the bill "as charged" up to the plan's limits, × any pre-authorisation pro-ration (for example 85% where the insurer applies one and no certificate was obtained).
4. **Deductible** (paid first by the patient).
5. **Co-insurance** on the remainder (MediShield Life uses tiers; most IPs use a flat 10%).
6. **Rider** covers part of steps 4 and 5:
   - Legacy rider (before 1 April 2026): covers deductible and co-insurance; patient pays 5% co-payment, capped at $3,000 a year for panel or pre-authorised claims.
   - New rider (from 1 April 2026): does not cover the minimum IP deductible; patient pays deductible + 5% co-payment, capped at $6,000 a year for panel or pre-authorised claims (cap excludes the deductible).
7. **MediSave** pays what's left, up to withdrawal limits.
8. **Cash** = the remainder.

**Current figures to load (verify each against its source before demo day)**

| Parameter | Value | Source |
| --- | --- | --- |
| MediShield Life deductible, Class A or private, age 80 and below | $3,500 | [CPF](https://www.cpf.gov.sg/member/annex/understand-medishield-life-payouts) |
| MediShield Life deductible, Class B2/B2+/B1, age 80 and below | $2,500 | CPF |
| MediShield Life deductible, Class C, age 80 and below | $2,000 | CPF |
| MediShield Life deductible, day surgery, age 80 and below | $1,500 | CPF |
| MediShield Life co-insurance | 10% first $5,000; 5% next $5,000; 3% above $10,000 | CPF |
| MediShield Life pro-ration, private hospital, Citizen | 16% ward, 10% surgical | CPF |
| MediShield Life pro-ration, private day surgery, Citizen | 21% ward, 15% surgical | CPF |
| New rider co-payment | 5%, capped at $6,000/year excluding deductible (panel or pre-authorised) | [MOH](https://www.moh.gov.sg/newsroom/integrated-shield-plan-rider-framework/) |
| Legacy rider co-payment cap | $3,000/year | [Income](https://www.income.com.sg/health-insurance/incomeshield-standard-plan) |
| MediSave inpatient | $1,130 for the first 2 days, then $400/day | [Income guide](https://www.income.com.sg/blog/medisave-things-to-know) |
| MediSave day surgery | $830/day, plus a surgical limit of $240 to $5,290 by procedure table | Income guide |
| MediShield Life claim limits | To load | CPF claim limits table |
| Age 81 and above deductibles; PR and foreigner pro-ration | See CPF page | CPF |

**Test case from AIA's worked example:** a $200,000 bill with a $3,500 deductible and 10% co-insurance gives $23,150 deductible plus co-insurance. With a new rider on a panel or pre-authorised claim, the patient pays $9,500 ($3,500 + the $6,000 cap) and the rider pays $13,650. The engine must reproduce this exactly.

## Data sources

All data is public and official. Download it once, convert it with a script, and load it into Firestore. The app caches it on the device so the benchmark check works offline.

| Dataset | What we use | Where | Load into |
| --- | --- | --- | --- |
| MOH fee benchmarks | Surgeon (2,100 procedures), anaesthetist (500), hospital (21 procedures + 8 conditions), inpatient attendance | [MOH page](https://www.moh.gov.sg/managing-expenses/bills-and-fee-benchmarks/hospital-bills-and-fee-benchmarks/), Excel download | Firestore `benchmarks/{tospCode}` |
| MOH bill amounts | Median bill and range per procedure, hospital and ward type | MOH procedure pages, such as [SF836A](https://www.moh.gov.sg/managing-expenses/bills-and-fee-benchmarks/cost-financing/tosp-sf836a-bill-information/) | Firestore `bills/{tospCode}/hospitals/{id}` |
| Table of Surgical Procedures (TOSP) | Code, description, table (1A to 7C) for MediSave surgical limits | MOH / CPF | Firestore `tosp/{code}` and a bundled JSON for local fuzzy search |
| MediShield Life rules | Deductibles, co-insurance, pro-ration, claim limits | [CPF](https://www.cpf.gov.sg/member/annex/understand-medishield-life-payouts) | Remote Config `rules` |
| MediSave limits | Inpatient, day surgery, surgical tables | CPF withdrawal limits PDF | Remote Config `rules` |
| IP rider rules | Co-payment caps, deductible coverage by rider date | [MOH](https://www.moh.gov.sg/newipriders/) | Remote Config `rules` |

**Loading steps**

1. Download the benchmarks Excel and save it to `/data/raw/`, with the download date in the filename.
2. Write `/data/scripts/import-benchmarks.ts` to parse it with SheetJS into `{tospCode, description, table, surgeonMin, surgeonMax, anaesMin, anaesMax}`.
3. Scrape or copy the bill pages for the 3 to 5 demo procedures into `/data/raw/bills/*.json` (a full scrape is optional).
4. Upload with the Firebase Admin SDK; set Firestore rules so these collections are read-only for clients.
5. Write `/shared/rules/rules.v1.json` with every figure from the calculator section, with a `source` and `verifiedOn` field on each. Publish the same JSON to Remote Config.
6. Put a data note in the README with sources and dates, and check MOH's website terms before redistributing the files in the public repo. Otherwise ship only the import script plus a small sample.

**Demo procedures (pick 3 to 5 with good data):** for example, knee arthroscopy, cataract surgery, haemorrhoidectomy (SF836A), shoulder cuff repair (SB710S), colonoscopy. Check each one has a benchmark and bill data for both private and public hospitals.

## Screens and user flow

One linear flow of six screens, plus a privacy receipt reachable from anywhere. Every AI output carries an "On-device" or "Cloud" badge.

1. **Welcome.** The promise in one line, a 3-step preview, and "Estimate only, not financial or medical advice." A button starts the on-device model download, with a progress bar.
2. **Your coverage.** Scan or upload the policy schedule, or choose "No IP, MediShield Life only." Show the extracted fields as editable chips: plan tier, ward entitlement, deductible, co-insurance, rider yes/no, rider start date. Highlight any field the model returned as null.
3. **Your quote.** Scan the estimate, or pick a procedure from the list and a hospital. Show the procedure match with its MOH code and confidence, plus a "Not right? Choose another" option.
4. **What you'll pay.** The waterfall bar (Bill, then MediShield Life/IP, rider, MediSave, cash), with the cash figure large. Tap any segment for the rule and its source. Show a benchmark strip under each fee line: below, within or above the MOH range, plus the median at other hospitals.
5. **Compare.** Cards for the same procedure: your quote; with a panel doctor and pre-authorisation; at a public hospital (subsidised and unsubsidised). Each card shows cash and the difference from yours.
6. **Ask and act.** Suggested questions ("Why doesn't my rider cover the deductible?") and free chat (cloud, anonymous). A "Draft a query" button produces a letter with your details filled in on the device.
7. **Privacy receipt** (a drawer). A list of every cloud call: time, task, and the exact JSON sent. Also a count: "12 steps on-device, 3 in the cloud, 0 personal fields sent."

**States to design:** model downloading, no on-device model (manual entry plus a consent prompt), offline (calculator and cached benchmarks still work; chat disabled with a reason), low-confidence extraction, and procedure not in the dataset.

**Look:** calm, trustworthy and plain. Large numbers, Singapore dollar formatting, and colour used only for meaning (cash in the accent colour; above-benchmark in amber). Mobile-first, accessible contrast, keyboard navigable on web.

## Design quality: no AI-template look

Recova must look like a calm, precise product a designer made for nervous patients, not a generated template. Design is a quarter of the score, and judges have seen hundreds of purple-gradient AI apps.

**Use the UI skills installed on your laptop.** Claude must load the relevant skill before each kind of UI work:

| Skill | When Claude loads it | What it's for in Recova |
| --- | --- | --- |
| `frontend-design` | Before writing any UI (Phase 5 start) | Set the aesthetic direction, type, colour and layout; avoid templated defaults |
| `ui-ux-pro-max` | Same time, to pick tokens | Choose a health-finance palette and font pairing from its data; UX and accessibility rules |
| `premium-frontend-ui` | Polish pass on each screen | Typography detail, spacing rhythm, finishing touches |
| `dataviz` | Before building the waterfall, benchmark strips and compare cards | Correct chart form, colour by meaning, accessible labels |
| `ui-animation` or `motion-dev-animations` | Micro-interactions only | Waterfall segments growing in, cash figure counting up, badge changes; must respect reduced-motion |
| `web-design-guidelines` | Review pass in Phase 10 | Audit every screen against interface guidelines; fix all findings |

Skip `gsap-framer-scroll-animation`: Recova has no long scrolling pages, and scroll effects would read as decoration.

**Direction**

- **Feel:** a well-made bank or hospital statement. Calm, editorial, trustworthy; whitespace does the work.
- **Colour:** warm off-white background, deep ink text, one accent (for example deep teal) reserved for "what you pay", amber only for "above benchmark". No gradients. Dark mode optional, not a priority.
- **Type:** a characterful but readable pairing chosen with `ui-ux-pro-max` (for example a serif for big figures and headings, a clean sans for UI). Maximum two weights. Tabular numerals for all money. Format as S$12,340.
- **Hierarchy:** one hero number per screen (your cash), everything else quieter.
- **Icons:** one thin line set (Lucide), used sparingly. The On-device and Cloud badges are small, quiet labels with a lock or cloud icon.
- **Copy:** short, plain and kind, written for a worried patient. No marketing language.

**Banned: the classic AI-made tells**

- Purple or blue gradients, glowing blobs, glassmorphism, neon accents
- Sparkle icons or "AI-powered" badges; emoji used as icons
- Hero copy like "Unlock the power of AI" or "Revolutionise your healthcare"
- Three-column feature-card grids; every element in an identical rounded card with a drop shadow
- Default Tailwind slate palette with Inter everywhere and no type hierarchy
- Everything centred; oversized rounded corners on everything
- A lone spinner as the loading state; placeholder or filler copy
- Invented stats or testimonials

**Rules that keep it consistent**

- All colours, spacing, radii and type sizes live in one tokens file; no hard-coded values in components.
- An 8-point spacing scale; consistent radii (small for chips, medium for panels).
- Loading states are skeletons shaped like the real content; every empty and error state has a next step.
- WCAG AA contrast, visible focus rings, 44px touch targets, full keyboard navigation.
- Mobile-first layouts that also look intentional on a wide desktop (a readable max width, not stretched).

*Done when:* someone shown the screenshots can't tell it was AI-generated, Lighthouse accessibility is 95+, and the `web-design-guidelines` review passes with no major findings.

## Tech stack and repo structure

| Layer | Choice | Why |
| --- | --- | --- |
| Web | Vite + React + TypeScript, installable PWA, Tailwind | Fast to build; works offline; easy to host |
| Android | Kotlin + Jetpack Compose, CameraX, ML Kit text recognition (only if a device is found) | Native Gemini Nano via `firebase-ai-ondevice` |
| iOS (second) | SwiftUI, Vision OCR | Apple Foundation Models via `FirebaseAILogic` |
| AI | Firebase AI Logic hybrid; Gemini Developer API backend | Required by the hackathon |
| Security | App Check (debug provider for dev; reCAPTCHA Enterprise for the hosted web; Play Integrity for Android) | Required by the hackathon |
| Auth | Firebase Anonymous Auth | Per-user quota and Firestore rules without collecting identity |
| Data | Firestore (read-only benchmark collections) | Shared dataset across platforms |
| Config | Remote Config (`rules`, `prompts_version`, feature flags) | Change rates without redeploying |
| Hosting | Firebase Hosting | Live URL for judges |
| Validation | Zod (web), kotlinx.serialization (Android) | Privacy gate and model-output checks |
| Tests | Vitest + Playwright (web), JUnit (Android) | Calculator and gate correctness |

**Repository layout**

```
recova/
  LICENSE                 Apache-2.0
  README.md
  docs/                   architecture.png, screenshots, demo script
  shared/
    rules/rules.v1.json   rates, caps, limits, each with source + verifiedOn
    prompts/              T1-T7 prompts, schemas, test cases
    fixtures/             fictional policies, quotes, expected outputs
  data/
    raw/                  downloaded MOH/CPF files (or a sample)
    scripts/              import-benchmarks.ts, upload.ts
  web/
    src/ai/               hybridModel.ts, tasks/*.ts, privacyGate.ts
    src/calc/             waterfall.ts (+ tests)
    src/ui/               screens and components
  android/
    app/src/main/java/.../ai, calc, ui
  ios/                    (stretch)
  firebase.json, firestore.rules, remoteconfig.template.json
```

**Rules for the repo:** never commit `firebaseConfig` secrets beyond the public web config; never commit App Check debug tokens (use `.env.local` and `local.properties`, both git-ignored). Port the calculator from TypeScript to Kotlin and run the same fixture tests on both.

## Code quality

Judges read the repo to confirm Firebase AI Logic is really used, so the code itself is part of the impression. These rules apply to every phase.

**Every phase ends with `npm run check` passing.** That script runs `tsc --noEmit`, ESLint and the tests. Claude must run it and fix every error and warning before saying a phase is done.

| Area | Rule |
| --- | --- |
| Types | TypeScript strict mode; no `any`; model outputs parsed with Zod before use |
| Lint and format | ESLint (typescript-eslint, react-hooks) and Prettier, run on save and in `npm run check` |
| Structure | Folders by feature (`ai/`, `calc/`, `privacy/`, `data/`, `ui/`); one Firebase init file; no business logic inside components |
| Size | Components under about 200 lines; functions do one thing; pure functions for all calculations |
| Naming | Descriptive names; no abbreviations like `tmp`, `data2` or `handleStuff` |
| Comments | Explain why, not what; each AI task file starts with a short note on its inference mode and why |
| Errors | Every async call has a handled error state shown in the UI; no silent catches |
| Clean commits | No dead code, commented-out blocks, stray `console.log` or TODOs left in committed code |
| Dependencies | Keep them few: React, Firebase, Zod, Tailwind, Lucide, Motion, Vitest, Playwright; SheetJS only in the import script |
| Secrets | `.env.local` and debug tokens git-ignored; check `git status` before every commit |
| Git | Small commits with clear messages (for example `feat(calc): rider co-payment cap`); push after each phase |
| Tests | Calculator and privacy gate fully covered; one Playwright test for the main flow |

**Code review pass in Phase 10:** Claude reads the whole repo as a judge would, removes anything unused, makes names and folder structure consistent, and updates the README to match the final code.

## Build plan

Work in this order; each phase has a done test. The web app should be submittable by the end of phase 7, so everything after it only adds score.

- [ ] **Phase 0: Foundations.** Create the Firebase project, AI Logic with the Gemini Developer API, App Check with debug tokens, Anonymous Auth, Firestore, Remote Config, Hosting. Create the public GitHub repo with the Apache-2.0 license and the layout above. *Done when:* a hello-world web page calls Firebase AI Logic in `PREFER_ON_DEVICE` mode and prints which model answered.
- [ ] **Phase 1: Rules and calculator.** Write `rules.v1.json` with sources, then `waterfall.ts` with full step-by-step output. *Done when:* 15+ fixture tests pass, including the AIA $200,000 case, legacy versus new rider, panel versus non-panel, private versus public, and MediSave caps.
- [ ] **Phase 2: Data.** Import the MOH benchmarks and bill data for the demo procedures into Firestore, and build the local TOSP fuzzy search. *Done when:* typing "knee scope" returns the right TOSP code in the top 3.
- [ ] **Phase 3: Privacy layer.** Regex scrub (NRIC, phone, email, postcode, policy number), the T1 on-device name and diagnosis scrub, and the `sendToCloud` gate with the receipt log. *Done when:* a fixture full of fake personal data produces a gate payload with zero personal fields, and a deliberately bad payload is blocked.
- [ ] **Phase 4: Extraction.** T2 policy and T3 quote extraction on-device, with schema validation, one retry, and manual-edit fallback. *Done when:* 5 fictional policies and 5 quotes extract correctly at least 90% of fields, measured by a script.
- [ ] **Phase 5: Web UI and PWA.** All screens and states, with badges, the waterfall, comparisons, benchmark strips and the receipt drawer. Make it an installable, mobile-friendly PWA: on phone browsers, detect that no on-device model exists, switch to manual entry, and explain why. *Done when:* the full flow runs on desktop Chrome with the model, without the model, offline, and in Safari on your iPhone 14.
- [ ] **Phase 6: Cloud features.** T4 matching, T6 chat, T7 letters with local placeholder filling. *Done when:* every cloud call appears in the receipt and passes the gate.
- [ ] **Phase 7: Ship web and submit.** Deploy to Firebase Hosting with App Check enforced (reCAPTCHA Enterprise), write the README, record the video, and submit to Devpost as Web. *Done when:* a friend on another computer completes the flow from the README alone, and the Devpost entry is submitted. Edit the entry later if iOS gets done before the deadline.
- [ ] **Phase 8: iOS.** Prerequisites: an iPhone 15 Pro or newer with Apple Intelligence on (start the model download a day early), a Mac with Xcode, an Apple ID. Add the iOS app to the Firebase project; add `FirebaseAILogic` and `FirebaseAppCheck` via Swift Package Manager (12.13.0+); App Check debug provider. Build a SwiftUI app: camera scan, Vision OCR, `HybridModel` with the on-device model for private steps, a new session per request, the calculator ported to Swift with the same fixtures, the same screens and badges. *Done when:* the full flow runs on the iPhone in airplane mode (except chat), with numbers identical to the web.
- [ ] **Phase 9: Android (only if a supported phone is found).** Same as iOS, with `firebase-ai-ondevice`, CameraX and ML Kit text recognition. *Done when:* the same test as iOS passes on the phone.
- [ ] **Phase 10: Polish.** Accessibility pass, copy edit, empty states, a small "How it works" page with the architecture picture, performance (first result under 10 seconds on-device).
- [ ] **Phase 11: Final submission.** Update the video and description for every platform finished, tick the platforms on Devpost, then verify the live links from a logged-out browser. Only claim a platform the video shows running.

## Testing and quality bar

**Fixtures.** Create 5 fictional policy schedules and 5 fictional quotes (made-up names, NRIC-shaped fake numbers, addresses). Write each as text and as a photographed printout. Store the expected extraction and expected waterfall beside each. Never use a real person's documents in the repo or video.

| Area | Test | Bar |
| --- | --- | --- |
| Calculator | Fixture cases on web and Android, from the same JSON | 100% pass, identical numbers on both platforms |
| Privacy gate | Fuzz the gate with strings containing NRICs, phones, emails, postcodes, names | 0 leaks; every blocked call logged |
| Extraction | Field-level accuracy script over fixtures | At least 90%; nulls instead of guesses |
| Procedure match | 30 everyday phrasings for the demo procedures | Correct code in top 3 for at least 90% |
| Hybrid routing | Run with the model available, downloading, absent, and offline | Each state works; badges are always right |
| UI | Playwright run of the full web flow; manual pass on Android | No dead ends; every error has a next step |
| Accessibility | Lighthouse and keyboard-only run | Lighthouse accessibility 95+ |
| Security | App Check enforced; Firestore rules deny client writes | Verified in console |
| Fresh install | Clone the repo, follow the README on a clean machine | Runs without help |

**Before submitting:** run the full test suite, open the hosted URL in a logged-out incognito window, and open the YouTube link logged out.

## Demo video script (3:00)

Public on YouTube, English captions on, under 3 minutes. Show each claimed platform actually running. Use fictional documents only.

| Time | Show | Say |
| --- | --- | --- |
| 0:00 to 0:20 | A person holding a hospital quote and an insurance letter | "Your surgeon quotes $18,000. You have MediShield Life, an Integrated Shield Plan and a rider. How much do you actually pay? In Singapore almost nobody can answer that, and since April 2026 the rules changed again." |
| 0:20 to 0:35 | App welcome screen | "Recova reads your documents on your device. Your name, NRIC and diagnosis never leave it." |
| 0:35 to 1:05 | Web (or iPhone if built): upload or scan the policy; fields appear with "On-device" badges | "Gemini Nano in Chrome, or Apple's on-device model on iPhone, reads the policy right here: plan, deductible, rider and when it started." |
| 1:05 to 1:25 | The quote; procedure matched to its MOH code | "It matches the procedure to MOH's official code. The cloud only ever sees the procedure, not you." |
| 1:25 to 1:55 | The waterfall; tap the rider segment | "Here's the split: insurance, rider, MediSave, and your cash. Every number comes from exact code using CPF and MOH rules, not from AI guessing." |
| 1:55 to 2:15 | Compare cards: panel doctor, public hospital | "With a panel doctor and pre-authorisation you'd save this much. At a public hospital, this much." |
| 2:15 to 2:30 | Wi-Fi or airplane mode off; reading and maths still work | "No connection? The reading and maths still work, because they run on the device." |
| 2:30 to 2:45 | Open the privacy receipt | "This is everything that went to the cloud: a few anonymous numbers. That's Firebase AI Logic hybrid inference, routed by privacy." |
| 2:45 to 3:00 | The same case on every finished platform (web, phone browser fallback, iOS if built); logo and URL | "One Firebase backend, private where it can be, never leaky where it can't. Know what you'll pay before you go in." |

**Recording tips:** use screen recording on the device rather than filming a screen; keep the on-device badges visible; add captions in the editor; make a 30-second backup cut in case of upload problems.

## Devpost description and README

The description must cover how Firebase AI Logic is used, the features, and the value. Use this outline for both Devpost and the README.

**Devpost description**

1. **Inspiration.** One paragraph: the Singapore payment layers, private bills up about 13% a year from 2019 to 2024, the April 2026 rider changes.
2. **What it does.** The 7 steps from the product section, one line each.
3. **How we built it, and how we use Firebase AI Logic.** The task-routing table in short form; name the inference modes; the privacy gate; Remote Config for rules; App Check; Firestore; Anonymous Auth; Hosting. Link the source files.
4. **Why hybrid.** "The device understands your documents; the cloud reasons about anonymous patterns; exact code does the money." Include the receipt screenshot.
5. **Challenges.** Token limits on phones, single-turn on-device prompts, keeping extraction honest with nulls.
6. **Accomplishments.** Zero personal fields sent; calculator verified against official worked examples; works offline.
7. **What's next.** More procedures, insurer-specific plans, Chinese, Malay and Tamil, and other countries' benchmark data (for example US Medicare).
8. **Built with.** List the frameworks, Firebase products and AI coding tools used.
9. **Disclaimer.** Estimates only; not financial, medical or insurance advice; data sources and dates.

**README sections**

- One-line pitch, screenshot, live demo link, video link
- "Where Firebase AI Logic runs": direct links to `web/src/ai/hybridModel.ts`, each task file, and the Android equivalents
- Architecture picture
- Setup: Firebase project, App Check debug token, Chrome flag or supported Android device, `npm install`, `npm run dev`; Android Studio steps
- Data sources with links and download dates
- Tests: how to run them
- License (Apache-2.0) and disclaimer
- Pre-existing code disclosure ("none", or list it)

## Risks and open questions

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Wrong figures in the calculator | Credibility with judges and users | Every rate in `rules.v1.json` has a source link and a verified date; fixture tests against official worked examples; "Estimate only" label |
| Insurer plans differ in detail | Estimates off for some users | Read parameters from the user's own policy; let them edit every field; list what isn't modelled |
| Seen as financial or insurance advice | Regulatory and trust risk | Never recommend a product; show facts and options only; disclaimer on the welcome and results screens |
| On-device extraction is unreliable | Bad numbers downstream | Schema validation, nulls instead of guesses, editable chips, manual entry fallback |
| No supported Android or Apple device | Lose the multi-platform bonus | Confirm devices first; web alone still qualifies for Best Web and overall prizes |
| On-device model not available on the judge's machine | Judges see only the cloud path | Hosted app explains the Chrome flag; the video shows on-device clearly; cloud fallback still respects the privacy gate |
| Free-tier cloud quota runs out during judging | Broken demo during judging | Cache answers for suggested questions; rate-limit per anonymous user; monitor usage until Dec 17 |
| MOH data terms | Repo may not be allowed to redistribute files | Check site terms; ship the import script plus a small sample if unsure |
| Health data sensitivity | User trust | Nothing stored in the cloud; local history is opt-in and deletable |

**Open questions for you**

- Can you get an iPhone 15 Pro or newer and a Mac before the deadline? Without both, iOS is out.
- Any supported Android phone to borrow? Without one, Android is out.
- App name is Recova. Show "Independent tool, not affiliated with CPF, MOH or any insurer" in the app footer and on Devpost.
- Solo or team? With a teammate, iOS can start in parallel after phase 1.

## Kickoff prompt for Claude

Save this whole doc into the repo as docs/HANDOVER.md, open Claude in the repo folder, and paste this to start coding. Work one phase at a time and review each phase's done test before moving on. Requirements, deadlines and the submission checklist are in the "#BuildHybridAI Setup Checklist" doc (https://claude.ai/artifact/A381YbHt4r8Cbv3NyLHfr3).

```markdown
You are building "Recova" for the #BuildHybridAI 2026 hackathon (deadline Tue Dec 1, 6:00 AM SGT).
The full spec is in docs/HANDOVER.md. Read all of it first and follow it exactly.
Scope: Web (desktop Chrome + mobile-browser PWA fallback) first. iOS and Android come later, only if I have devices.

Hard requirements:
- Use the Firebase AI Logic SDK (firebase/ai) for every AI call, with hybrid inference
  (InferenceMode per task as in the Hybrid AI design table).
- App Check must be initialised; use the debug provider in dev, never commit tokens.
- Every AI result must show whether it ran on-device or in the cloud.
- All cloud calls go through privacyGate.sendToCloud() with a Zod allowlist schema.
- The money maths is deterministic TypeScript in src/calc, never AI.
- All rates come from shared/rules/rules.v1.json, each with a source.
- Apache-2.0 license (already in the repo); README links to the files where Firebase AI Logic is called.
- MOH Excel is at data/raw/moh-fee-benchmarks-2026-11-30.xlsx.

Quality rules (see the Code quality and Design quality sections):
- End every phase with `npm run check` passing (tsc, ESLint, tests). Fix everything first.
- Before any UI work, load my installed UI skills as the Design quality table says:
  frontend-design and ui-ux-pro-max to set direction and tokens, dataviz for charts,
  premium-frontend-ui for polish, ui-animation or motion-dev-animations for micro-interactions,
  web-design-guidelines for the final review. Never use the banned AI-template patterns.

Firebase web config (public, safe to commit):
const firebaseConfig = {
  apiKey: "AIzaSyB9zvrW3XaEScTGo7dr_PsDaXgOCLBE7MY",
  authDomain: "recova-d0036.firebaseapp.com",
  projectId: "recova-d0036",
  storageBucket: "recova-d0036.firebasestorage.app",
  messagingSenderId: "54935920264",
  appId: "1:54935920264:web:ebff36e79ec1ee81b3c93d"
};
Already set up in the console: AI Logic (Gemini Developer API), App Check enforced for AI Logic,
Firestore (asia-southeast1, production), Anonymous Auth with auto clean-up.

Start with Phase 0 only: the repo layout, a Vite + React + TypeScript web app with strict TS,
ESLint, Prettier and an `npm run check` script, Firebase init (AI Logic with GoogleAIBackend,
App Check debug provider, Anonymous Auth), and a test page that calls the model in
PREFER_ON_DEVICE mode and shows which model answered. Then stop, tell me exactly how to run it
and register the App Check debug token, and wait for me before Phase 1.
```
