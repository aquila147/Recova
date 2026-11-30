# Recova

**Know what you'll really pay before surgery.** Recova reads your Singapore Integrated Shield Plan policy and your hospital quote on your device, works the bill through MediShield Life, your Shield plan, your rider and MediSave with exact code, and checks every fee against MOH's own benchmarks. Your name, NRIC, diagnosis and policy number never leave your device.

**Live demo: https://recova-d0036.web.app** · [Android app (preview)](#android-preview) · Built for #BuildHybridAI 2026 with Firebase AI Logic.

![Recova welcome screen: an example statement for an ACL reconstruction, with S$851 to pay in cash](docs/screenshots/welcome.jpg)

## Try it

1. Open https://recova-d0036.web.app in desktop Chrome.
2. Click **Try the sample ACL documents**, then **Continue to your quote**, then **Try the sample ACL quote**, then **See what you'll pay**. The documents are fictional.
3. Open the **Reads on your device** pill at the top to see the privacy receipt: every step that ran on the device, and the exact bytes of anything that went to the cloud.
4. Ask one of the suggested questions under **Ask about your estimate** for a cloud answer built from anonymous figures only.

For on-device reading with Gemini Nano, use Chrome 139+ with **Prompt API for Gemini Nano** enabled in `chrome://flags`. Without it, Recova pre-fills the form from labelled lines instead and says why; nothing is sent to the cloud.

## Where Firebase AI Logic runs

Every AI call uses the Firebase AI Logic web SDK (`firebase/ai`) with hybrid inference, and each task picks its mode by how sensitive its input is.

| File                                                                           | Task                                                                                                                                                | Inference mode                     |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| [web/src/firebase.ts](web/src/firebase.ts)                                     | One Firebase init: App Check (reCAPTCHA Enterprise in production, debug provider in dev), Anonymous Auth, Firestore, `getAI` with `GoogleAIBackend` |                                    |
| [web/src/ai/hybridModel.ts](web/src/ai/hybridModel.ts)                         | `getGenerativeModel` with hybrid `InferenceMode`, on-device model download, text and image prompts                                                  |                                    |
| [web/src/ai/tasks/scrubPersonalData.ts](web/src/ai/tasks/scrubPersonalData.ts) | T1: hide names, addresses and diagnoses after a regex pass                                                                                          | `ONLY_ON_DEVICE`                   |
| [web/src/ai/tasks/readDocuments.ts](web/src/ai/tasks/readDocuments.ts)         | T2 policy and T3 quote reading, from scrubbed text or a photo                                                                                       | `ONLY_ON_DEVICE`                   |
| [web/src/ai/tasks/cloudTasks.ts](web/src/ai/tasks/cloudTasks.ts)               | T4 procedure matching on a close call; T6 questions as a chat                                                                                       | `PREFER_IN_CLOUD`; `ONLY_IN_CLOUD` |
| [web/src/ai/inferenceLabel.ts](web/src/ai/inferenceLabel.ts)                   | Turns `inferenceSource` into the On-device / Cloud badge on every AI result                                                                         |                                    |
| [web/src/privacy/privacyGate.ts](web/src/privacy/privacyGate.ts)               | `sendToCloud()`: the only path to the cloud (strict Zod allowlist, re-scan for personal data, receipt)                                              |                                    |

Prompts are versioned in [shared/prompts/](shared/prompts), each with its schema and test cases.

## How it works

- **The device reads, the cloud reasons about anonymous patterns, exact code does the money.** Document text is scrubbed (regex, then Gemini Nano) and read on the device. Only allowlisted, anonymous payloads can reach the cloud: procedure words with five MOH codes (T4), or a question with rounded figures and flags (T6).
- **The money** is deterministic TypeScript on integer cents in [web/src/calc/](web/src/calc), driven by [shared/rules/rules.v1.json](shared/rules/rules.v1.json), where every rate has a CPF or MOH source and a verified date. It reproduces AIA's worked example (S$200,000 bill, new rider, panel claim: S$9,500 out of pocket).
- **Null, never a guess.** Extracted numbers, dates and codes must appear in the document text, or the field is left blank for the user.
- **Benchmarks and options.** Each fee is checked against MOH's fee benchmark (GST included), and the same case is re-run for a panel doctor and for public hospital wards using MOH's median bills.
- **Offline.** Once the page has loaded, reading, the maths and the benchmarks keep working without a connection; questions to the cloud say they need one.

## Run it locally

Requirements: Node 20.16+ and desktop Chrome.

```sh
npm install
npm run dev        # http://localhost:5173 (fixed port; the API key only accepts it)
npm run check      # data build, tsc --noEmit, ESLint, Prettier, Vitest, debug-token leak check
```

**App Check debug token.** AI Logic has App Check enforced, so local development uses the debug provider:

1. Copy `web/.env.example` to `web/.env.development.local` (git-ignored, loaded only in dev).
2. Run `npm run dev` and open http://localhost:5173. The browser console prints `Firebase App Check debug token: …`.
3. In the Firebase console, open App Check → Apps → the web app → ⋮ → Manage debug tokens → Add debug token, and paste it.
4. Put the same value in `VITE_APPCHECK_DEBUG_TOKEN` in `web/.env.development.local`. Never commit it; `npm run check` fails if a debug token reaches a production build.

**Deploy.** `npm run deploy` builds with the public reCAPTCHA Enterprise site key in [web/.env.production](web/.env.production) and deploys to Firebase Hosting.

## Android (preview)

A minimal native app in [android/](android) reads a quote with Gemini Nano on the phone and works out the bill with the same rules as the web app. It uses the sample policy's terms and does not read policies yet.

- **Where Firebase AI Logic is called:** [android/app/src/main/java/sg/recova/app/ai/OnDeviceReader.kt](android/app/src/main/java/sg/recova/app/ai/OnDeviceReader.kt). It uses `firebase-ai` and `firebase-ai-ondevice` with `InferenceMode.ONLY_ON_DEVICE` and calls `checkStatus`, `download` and `warmUp` at start. Personal details are removed by [RegexScrub.kt](android/app/src/main/java/sg/recova/app/privacy/RegexScrub.kt) before the model sees the text, and nothing goes to the cloud.
- **Calculator:** [Waterfall.kt](android/app/src/main/java/sg/recova/app/calc/Waterfall.kt) is a port of `web/src/calc`. A JUnit test runs the same 26 shared fixtures and matches the web to the cent.
- **Needs:** JDK 17, Android SDK platform 36 and build-tools, and a phone that supports Gemini Nano (for example a Pixel 9 or newer, or a Honor Magic 7 Pro). If Gemini Nano is unavailable, the form is pre-filled from labelled lines and the app says so.

```powershell
cd android; .\gradlew.bat testDebugUnitTest assembleDebug
```

```powershell
adb install -r app\build\outputs\apk\debug\app-debug.apk; adb shell am start -n sg.recova.app/.MainActivity
```

Debug builds use the App Check debug provider. Run `adb logcat -s DebugAppCheckProvider`, copy the debug secret it prints, and add it under App Check → Apps → the Android app → Manage debug tokens. `adb logcat -s Recova` shows the Gemini Nano status.

## Tests

`npm run check` runs 262 tests, including:

- 26 shared calculator fixtures in [shared/fixtures/waterfall.cases.json](shared/fixtures/waterfall.cases.json), among them AIA's worked example and the welcome-screen case;
- the privacy gate against fictional documents full of fake personal data, 10 kinds of bad payload and 600 fuzzed questions (all blocked);
- extraction over 5 fictional policies and 5 quotes ([shared/fixtures/extraction/](shared/fixtures/extraction)) with mocked model output; the real Gemini Nano run in Chrome scored 98 of 100 fields;
- procedure search over 35 everyday phrasings.

## Data sources

> Source: Ministry of Health, Singapore — fee benchmarks and bill amount information. Used under the [Singapore Open Data Licence v1.0](https://data.gov.sg/open-data-licence).

| Data                                                                    | Source                                                                                                                                                                                          | Date                   | Where it lives                                                                                                   |
| ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Surgeon, anaesthetist, hospital and inpatient attendance fee benchmarks | [MOH hospital bills and fee benchmarks](https://www.moh.gov.sg/managing-expenses/bills-and-fee-benchmarks/hospital-bills-and-fee-benchmarks/) (Excel, excludes GST)                             | Downloaded 2026-11-30  | Full set in Firestore; a 19-procedure sample in [shared/data/sample/](shared/data/sample/benchmarks.sample.json) |
| Median bills per hospital and ward, 7 demo procedures                   | MOH TOSP bill information pages, for example [SB701K](https://www.moh.gov.sg/managing-expenses/bills-and-fee-benchmarks/cost-financing/tosp-sb701k-bill-information/) (2023 bills, include GST) | Transcribed 2026-11-30 | [data/raw/bills/](data/raw/bills) and Firestore                                                                  |
| MediShield Life, MediSave, rider and GST rules                          | CPF and MOH pages linked on each figure                                                                                                                                                         | Verified 2026-11-30    | [shared/rules/rules.v1.json](shared/rules/rules.v1.json)                                                         |

The app reads the full benchmarks from Firestore when signed in (anonymously) and falls back to bundled data. A fresh clone runs without the MOH workbook, which is not stored in this repo. To rebuild the full data, download the workbook from the MOH page into `data/raw/moh-fee-benchmarks-YYYY-MM-DD.xlsx` and run `npm run data:build`; `npm run upload -w data` refreshes Firestore with admin credentials kept outside the repo.

## AI tools disclosure

Recova was built with **Claude Code** (Anthropic) as the AI coding assistant, working from the specification in [docs/HANDOVER.md](docs/HANDOVER.md); progress and decisions are in [docs/PROGRESS.md](docs/PROGRESS.md). The app's own AI features use Firebase AI Logic (Gemini Nano on-device in Chrome, Gemini 3.5 Flash Lite in the cloud). Pre-existing code: none.

## Disclaimer

Recova is an independent tool. It is not affiliated with or endorsed by MOH, CPF or any insurer. Estimates only; not financial, medical or insurance advice.

## License

Code: [Apache-2.0](LICENSE). MOH data: [Singapore Open Data Licence v1.0](https://data.gov.sg/open-data-licence).
