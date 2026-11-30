# For you to do in Chrome

These need real hardware or your accounts; nothing here is blocking the code.

## 1. Real on-device extraction accuracy (Phase 4)

The unit tests use mocked model output. This run measures Gemini Nano itself.

1. Use desktop Chrome 139 or later. Open `chrome://flags`, enable **Prompt API for Gemini Nano** (and **Prompt API for Gemini Nano with Multimodal Input** for photos), then relaunch.
2. Open `chrome://on-device-internals` and check the model status is ready. If it says downloadable, the first run downloads it (a few GB).
3. In the repo, run:
   ```powershell
   npm run dev
   ```
4. Open http://localhost:5173/?dev=accuracy and click **Run accuracy check**. It reads the 5 fictional policies and 5 fictional quotes in `shared/fixtures/extraction/` on the device.
5. The target is **at least 90% of fields**. Misses are highlighted in the table. Open **Report as JSON**, copy it, and paste it to me in chat so I can tune the prompts.
6. Also try the main page (http://localhost:5173/) with:
   - pasted text from `shared/fixtures/extraction/quote-1.txt` (the ACL demo quote): the badge should read **On this device**;
   - a PDF: print `policy-1.txt` to PDF and upload it;
   - a photo: photograph a printout of `quote-1.txt` (JPEG or PNG). If Chrome cannot read images on your machine, the app should ask you to paste or type instead.

## 2. Load the data into Firestore (from Phase 2)

```powershell
gcloud auth application-default login
```

```powershell
npm run upload -w data
```

```powershell
npx firebase-tools login
```

```powershell
npx firebase-tools deploy --only firestore:rules
```

## 3. Offline check (Phase 5b)

1. With `npm run dev` running, open http://localhost:5173/ in Chrome and wait two seconds (the PDF reader and data preload).
2. Open DevTools → Network → set throttling to **Offline** (or switch Wi-Fi off).
3. The offline notice should appear. Run the sample flow (Try the sample ACL documents → Continue → Try the sample ACL quote → See what you'll pay). Reading, the result, the compare cards and the benchmark strips should all work.
4. Open the privacy receipt from the pill: there should be no cloud call for the benchmark while offline.

## 4. Firm per-user limit for questions (Phase 6)

The app stops at 10 questions a day per browser, but a user could clear that. For a firm cap, in the Firebase console open **AI Logic → Settings** and set a per-user rate limit (requests per minute per user) for the Gemini Developer API. Anonymous Auth gives each visitor their own user.
