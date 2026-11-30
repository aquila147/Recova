# Recova

Recova: see what you'll really pay, before you go in. A privacy-first hybrid AI app that reads your Singapore health insurance policy and hospital quote on-device and estimates your true out-of-pocket cost. Built with Firebase AI Logic for #BuildHybridAI 2026. Independent tool; not affiliated with CPF, MOH or any insurer.

> Status: Phase 5a (guided estimate flow) done; progress and decisions in [docs/PROGRESS.md](docs/PROGRESS.md). The full spec is in [docs/HANDOVER.md](docs/HANDOVER.md).

## Where Firebase AI Logic runs

| File                                                                           | What it does                                                                     |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| [web/src/firebase.ts](web/src/firebase.ts)                                     | The one Firebase init: App Check, Anonymous Auth, `getAI` with `GoogleAIBackend` |
| [web/src/ai/hybridModel.ts](web/src/ai/hybridModel.ts)                         | `getGenerativeModel` with hybrid `InferenceMode`, on-device model download       |
| [web/src/ai/tasks/helloHybrid.ts](web/src/ai/tasks/helloHybrid.ts)             | Phase 0 smoke test in `PREFER_ON_DEVICE` mode                                    |
| [web/src/ai/inferenceLabel.ts](web/src/ai/inferenceLabel.ts)                   | Maps `inferenceSource` to the On-device / Cloud badge shown on every AI result   |
| [web/src/ai/tasks/scrubPersonalData.ts](web/src/ai/tasks/scrubPersonalData.ts) | T1 personal-data scrub, `ONLY_ON_DEVICE`                                         |
| [web/src/privacy/privacyGate.ts](web/src/privacy/privacyGate.ts)               | `sendToCloud()`: the only path to the cloud (allowlist schema, re-scan, receipt) |

## Run it locally

Requirements: Node 20.16+ and desktop Chrome. For on-device answers, Chrome needs the built-in Prompt API (Gemini Nano) enabled; without it, `PREFER_ON_DEVICE` falls back to the cloud.

```sh
npm install
npm run dev        # http://localhost:5173 (fixed port; the API key only accepts it)
npm run check      # data build, tsc --noEmit, ESLint, Prettier, Vitest, debug-token leak check
```

### App Check debug token

AI Logic has App Check enforced, so local development uses the debug provider:

1. Copy `web/.env.example` to `web/.env.development.local` (git-ignored, loaded only in dev).
2. Run `npm run dev` and open http://localhost:5173. The browser console prints `Firebase App Check debug token: …`.
3. In the Firebase console, open App Check → Apps → the web app → ⋮ → Manage debug tokens → Add debug token, and paste it.
4. Put the same value in `VITE_APPCHECK_DEBUG_TOKEN` in `web/.env.development.local` so every browser reuses it. Never commit it.

## Data sources

> Source: Ministry of Health, Singapore — fee benchmarks and bill amount information. Used under the [Singapore Open Data Licence v1.0](https://data.gov.sg/open-data-licence).

| Data                                                                    | Source                                                                                                                                                                                          | Date                   | Where it lives                                                                                                   |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Surgeon, anaesthetist, hospital and inpatient attendance fee benchmarks | [MOH hospital bills and fee benchmarks](https://www.moh.gov.sg/managing-expenses/bills-and-fee-benchmarks/hospital-bills-and-fee-benchmarks/) (Excel, excludes GST)                             | Downloaded 2026-11-30  | Full set in Firestore; a 16-procedure sample in [shared/data/sample/](shared/data/sample/benchmarks.sample.json) |
| Median bills per hospital and ward, 6 demo procedures                   | MOH TOSP bill information pages, for example [SF836A](https://www.moh.gov.sg/managing-expenses/bills-and-fee-benchmarks/cost-financing/tosp-sf836a-bill-information/) (2023 bills, include GST) | Transcribed 2026-11-30 | [data/raw/bills/](data/raw/bills) and Firestore                                                                  |
| MediShield Life, MediSave and rider rules                               | CPF and MOH pages linked on each figure                                                                                                                                                         | Verified 2026-11-30    | [shared/rules/rules.v1.json](shared/rules/rules.v1.json)                                                         |

The app reads the full benchmarks from Firestore when signed in, and falls back to bundled data: the full set if the build had the workbook, otherwise the committed sample. A fresh clone runs without the workbook.

**Rebuilding the full data (optional).** The MOH workbook is not stored in this repo.

1. Download the fee benchmarks Excel from the [MOH page](https://www.moh.gov.sg/managing-expenses/bills-and-fee-benchmarks/hospital-bills-and-fee-benchmarks/).
2. Save it as `data/raw/moh-fee-benchmarks-YYYY-MM-DD.xlsx`, with the download date (git-ignored).
3. Run `npm run data:build` to write `shared/data/generated/` (git-ignored). Add `-w data -- --sample` to `npm run import:benchmarks` to refresh the committed sample instead.
4. To refresh Firestore, set `GOOGLE_APPLICATION_CREDENTIALS` to a service-account key outside the repo (or run `gcloud auth application-default login`), then run `npm run upload -w data`. Never commit the key; `*-firebase-adminsdk-*.json` is git-ignored.

## Disclaimer

Recova is an independent tool. It is not affiliated with or endorsed by MOH, CPF or any insurer. Estimates only; not financial, medical or insurance advice.

## License

Code: [Apache-2.0](LICENSE). MOH data: [Singapore Open Data Licence v1.0](https://data.gov.sg/open-data-licence).
