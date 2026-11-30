# Recova progress

Spec: [HANDOVER.md](HANDOVER.md). Updated after every meaningful step.

## Done

- **Phase 0: Foundations.** Vite + React + strict TS web app in `web/`, ESLint, Prettier, Vitest, `npm run check`. One Firebase init file (`web/src/firebase.ts`): App Check (debug provider in dev), Anonymous Auth, AI Logic with `GoogleAIBackend`. Test page calls the model in `PREFER_ON_DEVICE` and shows On-device / Cloud. Confirmed working in Chrome by the user.
- **Security fix.** App Check debug token lives in `web/.env.development.local` (git-ignored, loaded by Vite only in dev mode); the code reads it only inside `import.meta.env.DEV`. `npm run check` ends with `check:dist`, which runs a production build with a dummy reCAPTCHA key and fails if the token, or any UUID, appears in `web/dist`. Verified it fails on a deliberate leak.
- **Phase 1: Rules and calculator.**
  - `shared/rules/rules.v1.json`: every figure has `source` and `verifiedOn`; validated at load by a strict Zod schema (`web/src/calc/rules.ts`).
  - `web/src/calc/`: pure integer-cent modules, `medishieldLife.ts`, `integratedShieldPlan.ts`, `rider.ts`, `medisave.ts`, orchestrated by `waterfall.ts`. Output: gross bill, five segments that always sum to the bill (MediShield Life, IP, rider, MediSave, cash), every step with its working and the rule paths it used, plus plain-English assumptions whenever a policy value was missing.
  - `shared/fixtures/waterfall.cases.json`: 25 hand-worked cases shared by all platforms, including the AIA $200,000 case (new rider, panel: you pay $9,500, rider pays $13,650), legacy versus new rider, panel versus non-panel versus pre-authorised, private versus public, Citizen versus PR, day surgery, all three co-insurance bands, and MediSave limit and balance caps, rider design from purchase date (2025-12-15 legacy, 2026-04-01 new) and the user override. 101 tests pass.
- **Phase 2: Data** (code done; the Firestore upload needs you, see below).
  - `data/scripts/import-benchmarks.ts` (SheetJS) turns the MOH workbook into `shared/data/generated/benchmarks.json` (2,179 procedures with surgeon and anaesthetist ranges, 17 with hospital fee ranges, inpatient attendance fees) and `tosp-index.json` for search. Both are validated with Zod and rebuilt by `npm run data:build`, which `dev`, `build` and `check` run first.
  - `data/raw/bills/*.json`: MOH 2023 median bills (overall and per hospital and ward) for 6 demo codes: SF836A haemorrhoidectomy, SB718K knee arthroscopy, SB808K meniscectomy, SL809L cataract, SB710S rotator cuff repair, SF702C colonoscopy. Each has private and public figures.
  - `web/src/data/tospSearch.ts`: on-device search with everyday synonyms ("piles", "scope", "keyhole"), light stemming and one-typo tolerance. "knee scope" returns SB718K first; 29 of 30 everyday phrasings put a right code in the top 3 (97%; the miss is "hemorrhoid removal", which ranks the related anal-tag removal first).
  - `data/scripts/upload.ts` writes `benchmarks/{tosp}`, `meta/benchmarks`, `bills/{tosp}` and `bills/{tosp}/hospitals/{id}` (2,303 documents; `--dry-run` runs in `npm run check`). `firestore.rules` lets signed-in clients read those collections and denies every client write. 124 tests pass.

- **Licence and data decisions (final, from the user).** MOH fee benchmarks and bill amounts are treated as datasets under the Singapore Open Data Licence v1.0.
  - Wording lives in `web/src/data/attribution.ts`; `MohDataNotice` must sit beside any MOH figure, and `AppFooter` (on every page) carries the independence disclaimer plus the MOH notice. The README has both. No MOH logos or official-looking styling.
  - The workbook is untracked from now on (`git rm --cached`, `data/raw/*.xlsx` ignored; history not rewritten). The README explains how to download it and rebuild.
  - Data sources: `benchmarkRepository.ts` reads Firestore when signed in, then the full bundled data if the build had the workbook, then the committed 16-procedure sample (`shared/data/sample/benchmarks.sample.json`). Each lookup reports its source and any fallback reason. Tests cover the sample-only path, and the 30-phrasing search test runs only when the full data is present.
  - `upload.ts` uses Application Default Credentials (`GOOGLE_APPLICATION_CREDENTIALS` or gcloud), prints only which kind, and redacts the key path (every slash form and parent folder), file name and key contents from errors. `*-firebase-adminsdk-*.json` is git-ignored.

- **Phase 3: Privacy layer** (`web/src/privacy/`).
  - `regexScrub.ts`: labelled names, addresses, dates of birth, diagnoses and policy numbers, plus NRIC/FIN (also spaced and masked), SG phones, emails, postcodes and unlabelled policy-style IDs. Each becomes a placeholder such as `[NRIC_1]`; the originals stay in an in-memory vault for on-device letter filling (T7). The same value always gets the same placeholder across documents.
  - `onDeviceScrub.ts` + `ai/tasks/scrubPersonalData.ts` (T1, `ONLY_ON_DEVICE`): regex first, then the model lists unlabelled names, addresses and diagnoses. Only text copied verbatim from the chunk is accepted; there is one retry on invalid JSON; a cloud-sourced answer is refused; with no model or a failure the result is `regex-only` with a reason, so the UI can warn and ask consent. The prompt lives in `shared/prompts/t1-scrub-personal-data.v1.md` with its schema and 3 test cases.
  - `ai/structuredOutput.ts`: shared JSON-reply parsing, Zod validation and one retry (reused by T2/T3).
  - `cloudPayloads.ts`: strict allowlist for T4 match-procedure, T5 explain-line, T6 answer-question and T7 draft-letter: enums, numbers, TOSP codes and capped strings only.
  - `privacyGate.ts`: `sendToCloud()` validates, re-scans every string for regex patterns and for any value in the local vault, records the exact JSON in the receipt before sending, and logs every block. `receipt.ts` counts on-device steps, cloud calls, blocks and personal fields sent.
  - Done test met: the fictional policy and quote fixtures scrub to zero personal values while keeping every amount and the procedure; a T4 payload built from them is sent with 0 personal fields; 10 kinds of bad payload and 600 fuzzed questions (NRIC, phone, email, postcode, policy number, vault names) are all blocked and logged. 203 tests pass.

- **Phase 4: On-device extraction** (code done; the real Gemini Nano accuracy run is yours, see `MORNING.md`).
  - Demo: SB701K (Knee, MIS ACL or PCL reconstruction) is the default demo procedure (`web/src/data/demo.ts`). Its MOH 2023 bill data (GST inclusive, source URL) is in `data/raw/bills/sb701k.json`, and SB701K plus its knee-ligament neighbours are in the committed benchmark sample. "ACL", "ACL surgery", "torn ACL", "knee ligament surgery" and "cruciate ligament" put SB701K in the top 3 (35 phrasings now; all pass).
  - `web/src/extraction/`: field specs for T2 (8 policy fields) and T3 (12 quote fields), none personal; lenient value readers; grounding (every number, rate, date, code and length of stay must appear in the document, or it becomes null with status `not-in-document`); labelled-line prefill; `extractDocument` (section splitting under the on-device limit, Zod validation, one retry, model first and labelled lines filling gaps); `readDocument` (T1 scrub, then T2/T3). Prompts: `shared/prompts/t2-read-policy.v1.md`, `t3-read-quote.v1.md`.
  - `ai/tasks/readDocuments.ts`: T2/T3 `ONLY_ON_DEVICE`, with photo input (JPEG/PNG inline data) only where `LanguageModel.availability` says images are supported. PDFs go through pdf.js text extraction (`extraction/pdfText.ts`, loaded on demand) and are never given to a model.
  - No model, model off or a failed reply: the manual-entry form is shown, pre-filled from labelled lines, with a plain reason ("Chrome's built-in AI is not available in this browser, so nothing was read automatically and nothing left this device"). Verified in the browser pane, where the Prompt API exists but is disabled.
  - UI (after loading the frontend-design and ui-ux-pro-max skills): `ui/tokens.css` holds every colour, size, space and radius. `DocumentReaderPanel` → `SourcePicker` (paste, PDF, photo) → `FieldReview` (On-device badge, or the manual reason) → `FieldRow` ledger lines with editable values; empty fields get a dashed outline and "Not in your document. Please add it." Checked at desktop and 375px with no horizontal scroll.
  - Fixtures: 5 fictional policies and 5 quotes in `shared/fixtures/extraction/` with `expected.json`. Pair 1 is the demo (ACL reconstruction, private hospital, private IP, new-design rider, panel doctor, pre-authorised). The set mixes legacy riders (2019, 2025-12-15) and new ones (2026-04-01, 2026-05-04), panel and non-panel, no rider, B1 and Class A plans, private and public, day surgery and inpatient, labelled and prose layouts.
  - Accuracy: `extraction/accuracy.ts` scores field by field (null must match null; a value where the document is silent counts as a guess). Unit tests with mocked output: a correct model keeps 100% through scrub, validation and grounding; a weak model that drops all amounts still reaches ≥90% thanks to labelled lines; the pattern-only baseline scores 94% on these fixtures (it misses only the prose letter, policy-4). Real run: http://localhost:5173/?dev=accuracy (dev server only). 224 tests pass.

- **UI direction pass and Phase 5a: guided flow** (after reloading frontend-design, premium-frontend-ui and ui-animation).
  - Bugs fixed: TOSP codes are shielded from every scrub rule and T1 skips any span that holds one (SB701K always survives); the quote prefill reads "Hospital: Example Private Hospital" as the name; the old side-by-side layout is gone, and overflow is measured at 0 px on every step at 375, 800, 1024, 1280 and 1440.
  - Brand bar: Newsreader wordmark, a teal ledger-lines mark, and a "Reads on your device" pill with a lock.
  - Hero: the headline beside an "Example" statement card. Its numbers are real calculator output for the sample ACL documents (`flow/demoCase.ts`): S$28,520 bill; IP S$22,518, rider S$1,251, MediSave S$3,900, **you pay S$851 in cash**. The same case is in `waterfall.cases.json` for every platform.
  - Guided flow (`ui/flow/`): a numbered step rail (1 Your coverage → 2 Your quote → 3 What you'll pay), one step in focus, focus moved to each new step's heading, done steps ticked and revisitable. Step 1 offers "No Shield plan: MediShield Life only". Step 2 shows the matched MOH procedure with an on-device "Not right? Choose another" search. Step 3 runs `flow/toWaterfallInput.ts` (lists what is missing instead of guessing; states each default) and the calculator, then shows the cash figure, waterfall bar, ledger, "Filled in for you" notes, and "How we calculated this" (every step's working, the agreed rule readings, and the MOH Open Data Licence notice).
  - Drop zone: "Drop a PDF or photo, or paste text", a paste box revealed on demand, and "Try the sample ACL documents".
  - Statement texture: dotted leaders in the field ledger and segment legend, small-caps step numbers, flat 1px rules, no gradients or shadows. Teal only on the active step, primary buttons, the cash figure and the on-device stamps.
  - Motion: waterfall segments grow in (scaleX, 60 ms stagger) and the cash figure counts up once; both show the final state at once under reduced motion.
  - Optional fields (pro-rations, attendance fee, total, rider date) say "Leave it blank if it does not apply" and do not count as "needs you".

- **Phase 5b and the privacy receipt.**
  - Benchmark strips (`benchmarks/feeCheck.ts`, `ui/flow/BenchmarkStrips.tsx`): each fee against MOH's range raised by GST (new sourced rule `gst.rate` 9%, verified against MOH's own with-GST figures). Attendance is benchmarked per day times the stay. Below, within or above, with amber only for above. Then MOH's median total bill at other hospitals, and the Open Data Licence notice. The sample ACL quote is within range on all four fees.
  - Compare cards (`flow/compare.ts`): the calculator re-run with (a) panel doctor plus pre-authorisation, (b) a public subsidised ward (B2) and (c) a public unsubsidised ward (A), using MOH's SB701K median bills split in the quote's ward and surgical proportions. Sample case: same (already panel), S$0 cash (S$851 less), S$366.50 cash (S$484.50 less). Hand-checked in tests.
  - Result questions: Citizen or PR, and an optional MediSave balance ("skip if unsure"), wired into `toWaterfallInput`. Verified: a S$500 balance raises cash to S$4,251. Residency does not move the sample case because its Shield plan out-pays MediShield Life either way; it does in MediShield-only cases (calculator fixtures).
  - Privacy receipt (`privacy/receipt.ts`, `privacy/session.ts`, `ui/receipt/ReceiptDrawer.tsx`): one timeline of on-device steps (each scrub and read, with the engine that did it: Gemini Nano, patterns or exact code; calculation; comparison; benchmark check) and every cloud call with its exact JSON and byte count. Opened from the brand-bar pill (which shows the live step count) as a native modal dialog. The summary reads "7 steps on this device · 1 sent to the cloud · 0 personal details shared" for the sample run; personal details are counted by re-scanning every sent payload against the session vault.
  - Offline: rules, the benchmark sample, bills and the TOSP search are bundled; pdf.js and its worker are preloaded into memory after load; Firestore reads are skipped when offline and time out after 2.5 s; an offline notice says what still works. Not offline: the future cloud chat (T6), procedure matching in the cloud (T4) and letters (T7).

- **Review fixes and Phase 6 (cloud features).**
  - Waterfall: Shield plan solid slate, rider hatched, MediSave dotted, cash teal; short labels on the bar where a segment is a fifth of it or more; the legend uses the same fills. With a Shield plan the first line reads "MediShield Life (included in your Shield plan)".
  - Receipt: the Firestore read now succeeds against the uploaded data and is labelled "Public MOH data from Firestore, nothing about you"; the benchmark step says "SB701K ranges from Firestore (public MOH data), compared on this device". The doubled punctuation is gone.
  - From 1024 px the result sits beside an aside with the compare cards (stacked) and the benchmark strips.
  - T4 (`flow/procedureMatch.ts`, `ui/flow/useAutoMatch.ts`, `ai/tasks/cloudTasks.ts`, prompt `t4-match-procedure.v1.md`): a printed code or a clear local lead (25%) is used on the device with nothing sent; a close call sends only the procedure words and the five candidate codes through `sendToCloud()` (`PREFER_IN_CLOUD`), accepts only a candidate code, and shows the Cloud badge. Offline or on failure it keeps the local top match and says so. Live check: "knee keyhole ligament repair" was a close call and the cloud chose SB700K.
  - T6 (`ask/askLogic.ts`, `ask/ruleFacts.ts`, `ui/ask/`, prompt `t6-answer-question.v1.md`): "Ask about your estimate" with the three suggested questions and free text (300 characters). Each turn is an `answer-question` payload (procedure code, ward, plan yes/no, rider design, panel and pre-authorisation flags, figures rounded to S$10) through the gate into an `ONLY_IN_CLOUD` chat whose system prompt carries the public rules from `rules.v1.json`. Answers are trimmed to under 120 words at a sentence and end with "Check with your insurer to confirm." Disabled offline with a reason. Live check: a real answer came back with the Cloud badge; repeating the suggestion used the saved answer; a question with an NRIC was blocked before sending.
  - Quota: 10 questions per anonymous user per day (counted in this browser); suggested questions are cached per parameter set and do not count. 262 tests pass.
  - T7 letters: skipped this round, as agreed.

- **Phase 7: Deploy.** Live at https://recova-d0036.web.app (Firebase Hosting serving `web/dist`, immutable asset caching, nosniff / strict-origin / permissions headers; `npm run deploy`). Production App Check uses reCAPTCHA Enterprise (Fraud Defense) with the public site key in `web/.env.production`; dev keeps the debug provider and the leak check keeps debug tokens out of builds. The app now signs in anonymously at start. Verified on the live site with cleared site storage: the sample flow shows S$851, the receipt shows the Firestore read succeeding, App Check exchange returns 200, a suggested question gets a Cloud answer, and the console has no errors. README rewritten for judges; Devpost draft in `docs/DEVPOST.md` (Chrome accuracy 98/100).

## Decisions

- Node 20.16 is installed, so tooling is pinned to Vite 6, Vitest 3, ESLint 9, TypeScript 5.9 (newest majors need Node 20.19+/22+). Firebase 13.4 prints Node 24 engine warnings; harmless for the browser bundle.
- Cloud model for hybrid fallback: `gemini-3.5-flash-lite` (the SDK's own hybrid default).
- npm workspaces: root `package.json` proxies `dev`, `build`, `check` to `web/`. `.gitattributes` forces LF so Prettier passes on Windows.
- The Phase 0 test page is a plain developer page; UI skills load at Phase 5 as the spec says.
- Rules live in the repo now; publishing the same JSON to Remote Config is deferred to when the app reads it (Phase 5/6). The bundled copy stays as the offline default.
- Money is integer cents, rounded to the nearest cent at each rate step.
- Charge grouping for MediShield Life: hospital + attendance fees use the ward pro-ration and daily claim limit; surgeon + anaesthetist use the surgical pro-ration and TOSP table limit.
- Daily claim limit = $830 × days + $800 × first two days (CPF lists the $800 as an "additional limit for the first two days"). Day surgery uses the same daily limit for its day(s); CPF does not list a separate one.
- The IP pays "as charged", pro-rated only by factors the policy states (ward above entitlement; non-panel without pre-authorisation). A missing factor means none is applied, and the result says so in `assumptions`.
- The IP payout is never below what MediShield Life alone would pay. The waterfall shows MediShield Life's share as its own segment and the IP's extra on top.
- Rider co-payment: legacy = 5% of the claimable bill; new = 5% of the claimable bill above the deductible, plus the deductible. The cap ($3,000 legacy, $6,000 new) applies only to panel or pre-authorised claims; otherwise 5% is uncapped. One admission per policy year (no carry-over of caps or deductibles yet).
- Rider design (fixed after Phase 1 review, per MOH's new-requirements page): a rider is **new-design only if bought on or after 2026-04-01**; anything sold up to 31 Mar 2026 is existing-design (legacy), including riders bought from 27 Nov 2025 (they switch only at the first renewal after 1 Apr 2028). The optional user answer `riderDesign: "legacy" | "new"` wins over the date (for example after a switch). If neither date nor design is known, the engine assumes legacy, because new-design riders have only been sold since April 2026, and lists that in `assumptions`.
- MediSave pays your share up to the hospital daily limit plus the TOSP surgical limit, and the balance if known; it is not split per charge category.
- The MOH age 81+ deductibles exist on the CPF page but are not loaded: scope is ages 21 to 65.

- All rules figures are now verified (2026-11-30); the schema rejects any figure without a `verifiedOn` date. Legacy rider 5% and $3,000 cite MOH plus Income; IP 10% co-insurance cites Mount Elizabeth as a typical default the policy value overrides.
- Phase 2 data: MOH's workbook excludes GST while its bill pages and on-page benchmarks include it (9%); stored as published, with a `gstInclusive` flag, so Phase 5 must compare like with like.
- Only single-TOSP benchmarks are imported; MOH's two multi-TOSP rows (combined upper GI endoscopy and colonoscopy) and the medical-condition benchmarks are out of scope for planned surgery. The paediatric age-split row SH808P is skipped with a warning.
- No separate `tosp/{code}` collection: `benchmarks/{code}` already holds code, description and table, and the search index ships in the app bundle so it works offline.
- Search ranking prefers procedures MOH publishes hospital benchmarks for (its "common" set) and ranks child-only procedures lower unless the query asks for them (Recova is for adults).
- Firestore reads require a signed-in (anonymous) user. Tooling for the data scripts: tsx, SheetJS 0.20.3 from the SheetJS CDN (the npm registry copy is outdated and has known advisories), firebase-admin 13 (14 needs Node 22).
- Phase 3: blocked payloads are logged by task and reason only, not their JSON, because they may contain the very data that was refused. Sent payloads are stored exactly.
- Phase 3: a bare six-digit number with no $, S$ or SGD before it is treated as a postcode. That is safe for privacy; quotes write money with $ or commas, so extraction keeps its amounts.
- Phase 3: the app-wide gate instance and its cloud transport are wired in Phase 6 with the T4/T6/T7 tasks; the gate is built with an injected transport so it is fully testable now.
- Bundle size: Vite warns that the main chunk is over 500 KB since Firestore was added. Code-splitting is planned for Phase 5.
- Phase 4 design tokens: statement paper `#F5F4EF` (deliberately not the generated-UI cream `#F4F1EA`), blue-black ink `#1D2329`, deep teal `#0F5C5A` only for "what you pay" and On-device, amber `#8A5A00` only for above-benchmark; empty fields use a dashed ink outline, not amber. Newsreader (figures, headings) and Public Sans (UI), weights 400 and 600, tabular numerals. All pairs ≥4.96:1. Plain CSS with tokens in one file rather than Tailwind so far; Tailwind can come in Phase 5 if it earns its place.
- Phase 4: grounding is deliberately strict; a correct value the model rephrases (for example a date written in an unusual format) may be dropped to null and shown as "please add it". That fails safe: never a guess.
- Phase 4: photos cannot be scrubbed before the model sees them, so they go only to the on-device model and their values cannot be grounded; the user confirms each one.
- Phase 4: the pattern-only baseline scores 94% only because the fixtures are mostly labelled schedules (written by me); real documents will vary more. The real Chrome run is the honest number.
- Phase 4: tooling pins pdfjs-dist 4.10.38 (5.x needs Node 22). The leak check ignores only the reserved nil and max UUIDs, which Zod embeds in its validators.
- Phase 4: Google Fonts is loaded from `index.html`; self-hosting the two fonts (so no font request leaves the device) is a Phase 5/10 polish item.
- Phase 5a: the hero example shows cash after MediSave (S$851) with "after S$3,900 from MediSave" beside it, rather than the S$4,751 share before MediSave, because cash is what leaves the patient's pocket on the day.
- Phase 5a: residency defaults to Singapore Citizen and the MediSave balance to unknown (limits only); both become questions in Phase 5b.
- Phase 5a: an unknown panel or pre-authorisation status is treated as "no", which can only raise the estimate, and the result says so.
- Phase 5b: a Firestore benchmark read sends only the procedure code (for example `{"read":"benchmarks/SB701K"}`) and is listed in the receipt as a cloud call. One read per code per session; a refused read is not retried, an offline one is.
- Phase 5b: public hospital scenarios treat the doctor as panel and pre-authorised (most Shield plans do for public hospitals) and say so on the cards; cards are labelled as facts, not recommendations.
- Phase 5b: until the Firestore rules are deployed, the benchmark read is refused ("missing or insufficient permissions") and the bundled copy answers; the receipt says so.
- Phase 6: the daily question limit is enforced in the browser, which a determined user could reset. The firm limit should be Firebase AI Logic's per-user rate limit in the console (see `MORNING.md`); Phase 7 can add it.
- Phase 6: the T6 chat restarts whenever the anonymous parameters change, so answers never mix two estimates.
- Phase 6: T4 runs only when the quote printed no TOSP code; the sample ACL quote prints SB701K, so the demo shows T4 with a quote that does not.
- Phase 7: classic reCAPTCHA v3 can no longer be registered in App Check, so production uses `ReCaptchaEnterpriseProvider` (Fraud Defense). `Referrer-Policy: strict-origin` keeps the referrer-restricted API key working.
- Approved for this scope; to show later as plain-English assumptions in the app's "How we calculated this" panel (Phase 5): ward versus surgical fee grouping, the $800 extra for the first two days, the rider cap only for panel or pre-authorised claims, and MediSave as one total limit.

## Needs you

- **Upload the data to Firestore** (needs your Google login; the scripts are ready):
  1. `gcloud auth application-default login`, or set `GOOGLE_APPLICATION_CREDENTIALS` to a service-account key stored outside the repo.
  2. `npm run data:build`, then `npm run upload -w data`.
  3. `npx firebase-tools login`, then `npx firebase-tools deploy --only firestore:rules`.
  4. Optional: turn on App Check enforcement for Firestore in the console.
- MOH data licence: resolved (Open Data Licence v1.0, see Done).
- The insurer-specific factors (for example the 85% non-panel pro-ration) are read from each user's policy, not the rules file.

## Phase 9: Android (preview)

- Done: Kotlin + Compose app in `android/` (sg.recova.app, registered in Firebase), calculator port passing all 26 shared fixtures, regex scrub port with tests, T3 on-device reading via `OnDeviceReader.kt`, result screen with SB701K checks, privacy receipt. Debug APK builds.
- Not yet verified on the phone: adb does not see the Honor Magic 7 Pro (Windows shows the MTP device in an error state), so the Gemini Nano status and the App Check debug token are still to read.

## NEXT STEP

You: fix the phone's USB connection (HONOR Suite driver, USB debugging and "ADB in charge-only mode", accept the RSA prompt) so `adb devices` lists it; then install the APK, check `adb logcat -s Recova` for the Gemini Nano status, and register the debug token from `adb logcat -s DebugAppCheckProvider`. Then record the video, add its link to the README and `docs/DEVPOST.md`, and submit before 6:00 AM SGT.
