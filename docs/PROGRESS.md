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
- Approved for this scope; to show later as plain-English assumptions in the app's "How we calculated this" panel (Phase 5): ward versus surgical fee grouping, the $800 extra for the first two days, the rider cap only for panel or pre-authorised claims, and MediSave as one total limit.

## Needs you

- **Upload the data to Firestore** (needs your Google login; the scripts are ready):
  1. `gcloud auth application-default login`, or set `GOOGLE_APPLICATION_CREDENTIALS` to a service-account key stored outside the repo.
  2. `npm run data:build`, then `npm run upload -w data`.
  3. `npx firebase-tools login`, then `npx firebase-tools deploy --only firestore:rules`.
  4. Optional: turn on App Check enforcement for Firestore in the console.
- MOH data licence: resolved (Open Data Licence v1.0, see Done).
- The insurer-specific factors (for example the 85% non-panel pro-ration) are read from each user's policy, not the rules file.

## NEXT STEP

Phase 4 (queued by the user): T2 policy and T3 quote extraction `ONLY_ON_DEVICE` on scrubbed text (pasted, PDF via pdf.js, or photo), Zod schemas, one retry, nulls, section splitting, manual-entry fallback; make SB701K the default demo procedure with its bill data; ACL search phrasings; 5 fictional policies and 5 quotes; field-level accuracy script; MORNING.md for the Chrome run.
