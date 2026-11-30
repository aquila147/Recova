/**
 * The one place Firebase is initialised: App, App Check, Anonymous Auth, Firestore and AI Logic.
 *
 * App Check is initialised before anything else talks to Firebase, because AI Logic
 * has App Check enforcement turned on and rejects calls without a valid token.
 */
import { getAI, GoogleAIBackend } from 'firebase/ai';
import { initializeApp } from 'firebase/app';
import {
  CustomProvider,
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check';
import { getAuth, signInAnonymously, type User } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// Public web config. The API key is restricted to localhost:5173 and the hosting domains.
const firebaseConfig = {
  apiKey: 'AIzaSyB9zvrW3XaEScTGo7dr_PsDaXgOCLBE7MY',
  authDomain: 'recova-d0036.firebaseapp.com',
  projectId: 'recova-d0036',
  storageBucket: 'recova-d0036.firebasestorage.app',
  messagingSenderId: '54935920264',
  appId: '1:54935920264:web:ebff36e79ec1ee81b3c93d',
};

export const firebaseApp = initializeApp(firebaseConfig);

function initAppCheck(): AppCheck {
  if (import.meta.env.DEV) {
    // A token from .env.local keeps one registered token across browsers; without one the
    // SDK mints a token and prints it to the console for registration.
    const debugToken = import.meta.env.VITE_APPCHECK_DEBUG_TOKEN;
    globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN =
      debugToken !== undefined && debugToken !== '' ? debugToken : true;
    // In debug mode the SDK exchanges the debug token itself and never asks this provider.
    const unusedInDebugMode = new CustomProvider({
      getToken: () => Promise.reject(new Error('Attestation is handled by the debug token.')),
    });
    return initializeAppCheck(firebaseApp, {
      provider: unusedInDebugMode,
      isTokenAutoRefreshEnabled: true,
    });
  }

  // Production: reCAPTCHA Enterprise (Fraud Defense), registered for this app in App Check.
  // The site key is public; no secret key is needed in the app or the console.
  const siteKey = import.meta.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY;
  if (siteKey === undefined || siteKey === '') {
    throw new Error('VITE_RECAPTCHA_ENTERPRISE_SITE_KEY must be set for production builds.');
  }
  return initializeAppCheck(firebaseApp, {
    provider: new ReCaptchaEnterpriseProvider(siteKey),
    isTokenAutoRefreshEnabled: true,
  });
}

export const appCheck = initAppCheck();

export const auth = getAuth(firebaseApp);

/** Signs in anonymously (or reuses the existing session) so quotas and rules apply per user. */
export async function ensureAnonymousUser(): Promise<User> {
  await auth.authStateReady();
  if (auth.currentUser !== null) {
    return auth.currentUser;
  }
  const credential = await signInAnonymously(auth);
  return credential.user;
}

/** Read-only MOH benchmark and bill data (see firestore.rules). */
export const firestore = getFirestore(firebaseApp);

export const ai = getAI(firebaseApp, { backend: new GoogleAIBackend() });
