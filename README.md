# Recova

Recova: see what you'll really pay, before you go in. A privacy-first hybrid AI app that reads your Singapore health insurance policy and hospital quote on-device and estimates your true out-of-pocket cost. Built with Firebase AI Logic for #BuildHybridAI 2026. Independent tool; not affiliated with CPF, MOH or any insurer.

> Status: Phase 0 (foundations). The full spec is in [docs/HANDOVER.md](docs/HANDOVER.md).

## Where Firebase AI Logic runs

| File                                                               | What it does                                                                     |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| [web/src/firebase.ts](web/src/firebase.ts)                         | The one Firebase init: App Check, Anonymous Auth, `getAI` with `GoogleAIBackend` |
| [web/src/ai/hybridModel.ts](web/src/ai/hybridModel.ts)             | `getGenerativeModel` with hybrid `InferenceMode`, on-device model download       |
| [web/src/ai/tasks/helloHybrid.ts](web/src/ai/tasks/helloHybrid.ts) | Phase 0 smoke test in `PREFER_ON_DEVICE` mode                                    |
| [web/src/ai/inferenceLabel.ts](web/src/ai/inferenceLabel.ts)       | Maps `inferenceSource` to the On-device / Cloud badge shown on every AI result   |

## Run it locally

Requirements: Node 20.16+ and desktop Chrome. For on-device answers, Chrome needs the built-in Prompt API (Gemini Nano) enabled; without it, `PREFER_ON_DEVICE` falls back to the cloud.

```sh
npm install
npm run dev        # http://localhost:5173 (fixed port; the API key only accepts it)
npm run check      # tsc --noEmit, ESLint, Prettier, Vitest
```

### App Check debug token

AI Logic has App Check enforced, so local development uses the debug provider:

1. Copy `web/.env.example` to `web/.env.local` (git-ignored).
2. Run `npm run dev` and open http://localhost:5173. The browser console prints `Firebase App Check debug token: …`.
3. In the Firebase console, open App Check → Apps → the web app → ⋮ → Manage debug tokens → Add debug token, and paste it.
4. Put the same value in `VITE_APPCHECK_DEBUG_TOKEN` in `web/.env.local` so every browser reuses it. Never commit it.

## License

[Apache-2.0](LICENSE). Estimates only; not financial, medical or insurance advice.
