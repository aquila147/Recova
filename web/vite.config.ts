import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => {
  // A production build without the App Check site key would deploy a site that cannot call
  // AI Logic, so refuse to build one.
  if (mode === 'production') {
    const siteKey =
      process.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY ??
      loadEnv(mode, process.cwd(), 'VITE_').VITE_RECAPTCHA_ENTERPRISE_SITE_KEY;
    if (siteKey === undefined || siteKey === '') {
      throw new Error(
        'Set VITE_RECAPTCHA_ENTERPRISE_SITE_KEY in web/.env.production before a production build.',
      );
    }
  }
  return {
    plugins: [react()],
    server: {
      // The Firebase API key is restricted to http://localhost:5173, so never fall back to another port.
      port: 5173,
      strictPort: true,
    },
    preview: {
      port: 5173,
      strictPort: true,
    },
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  };
});
