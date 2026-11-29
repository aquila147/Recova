# Recova progress

Spec: [HANDOVER.md](HANDOVER.md). Updated after every meaningful step.

## Done

- **Phase 0: Foundations.** Vite + React + strict TS web app in `web/`, ESLint, Prettier, Vitest, `npm run check`. One Firebase init file (`web/src/firebase.ts`): App Check (debug provider in dev), Anonymous Auth, AI Logic with `GoogleAIBackend`. Test page calls the model in `PREFER_ON_DEVICE` and shows On-device / Cloud. Confirmed working in Chrome by the user.
- **Security fix.** App Check debug token lives in `web/.env.development.local` (git-ignored, loaded by Vite only in dev mode); the code reads it only inside `import.meta.env.DEV`. `npm run check` ends with `check:dist`, which runs a production build with a dummy reCAPTCHA key and fails if the token, or any UUID, appears in `web/dist`. Verified it fails on a deliberate leak.

## Decisions

- Node 20.16 is installed, so tooling is pinned to Vite 6, Vitest 3, ESLint 9, TypeScript 5.9 (newest majors need Node 20.19+/22+). Firebase 13.4 prints Node 24 engine warnings; harmless for the browser bundle.
- Cloud model for hybrid fallback: `gemini-3.5-flash-lite` (the SDK's own hybrid default).
- npm workspaces: root `package.json` proxies `dev`, `build`, `check` to `web/`.
- The Phase 0 test page is a plain developer page; UI skills load at Phase 5 as the spec says.

## NEXT STEP

Phase 1: write `shared/rules/rules.v1.json` and `web/src/calc/waterfall.ts` with 15+ fixture tests.
