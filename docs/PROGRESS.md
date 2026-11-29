# Recova progress

Spec: [HANDOVER.md](HANDOVER.md). Updated after every meaningful step.

## Done

- **Phase 0: Foundations.** Vite + React + strict TS web app in `web/`, ESLint, Prettier, Vitest, `npm run check`. One Firebase init file (`web/src/firebase.ts`): App Check (debug provider in dev), Anonymous Auth, AI Logic with `GoogleAIBackend`. Test page calls the model in `PREFER_ON_DEVICE` and shows On-device / Cloud. Confirmed working in Chrome by the user.
- **Security fix.** App Check debug token lives in `web/.env.development.local` (git-ignored, loaded by Vite only in dev mode); the code reads it only inside `import.meta.env.DEV`. `npm run check` ends with `check:dist`, which runs a production build with a dummy reCAPTCHA key and fails if the token, or any UUID, appears in `web/dist`. Verified it fails on a deliberate leak.
- **Phase 1: Rules and calculator.**
  - `shared/rules/rules.v1.json`: every figure has `source` and `verifiedOn`; validated at load by a strict Zod schema (`web/src/calc/rules.ts`).
  - `web/src/calc/`: pure integer-cent modules, `medishieldLife.ts`, `integratedShieldPlan.ts`, `rider.ts`, `medisave.ts`, orchestrated by `waterfall.ts`. Output: gross bill, five segments that always sum to the bill (MediShield Life, IP, rider, MediSave, cash), every step with its working and the rule paths it used, plus plain-English assumptions whenever a policy value was missing.
  - `shared/fixtures/waterfall.cases.json`: 25 hand-worked cases shared by all platforms, including the AIA $200,000 case (new rider, panel: you pay $9,500, rider pays $13,650), legacy versus new rider, panel versus non-panel versus pre-authorised, private versus public, Citizen versus PR, day surgery, all three co-insurance bands, and MediSave limit and balance caps, rider design from purchase date (2025-12-15 legacy, 2026-04-01 new) and the user override. 101 tests pass.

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
- Approved for this scope; to show later as plain-English assumptions in the app's "How we calculated this" panel (Phase 5): ward versus surgical fee grouping, the $800 extra for the first two days, the rider cap only for panel or pre-authorised claims, and MediSave as one total limit.

## Needs you (not blocking)

- The insurer-specific factors (for example the 85% non-panel pro-ration) are read from each user's policy, not the rules file.

## NEXT STEP

Phase 2: import the MOH benchmarks Excel (`data/raw/moh-fee-benchmarks-2026-11-30.xlsx`) with `data/scripts/import-benchmarks.ts`, load bill data for 3 to 5 demo procedures into Firestore, and build the local TOSP fuzzy search ("knee scope" returns the right code in the top 3).
