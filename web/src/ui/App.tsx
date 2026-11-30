import { useEffect } from 'react';
import { getBenchmarkRepository } from '../data/benchmarks';
import { ensureAnonymousUser } from '../firebase';
import { warmPdfReader } from '../extraction/pdfText';
import { BrandBar } from './brand/BrandBar';
import { OfflineNotice } from './common/OfflineNotice';
import { AccuracyPage } from './dev/AccuracyPage';
import { ReadDocumentsPage } from './home/ReadDocumentsPage';
import { HybridCheckPage } from './hybridCheck/HybridCheckPage';
import { AppFooter } from './legal/AppFooter';

// Developer pages are reachable only on the dev server: ?dev=hybrid or ?dev=accuracy.
const devPage = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('dev') : null;

function Page() {
  if (devPage === 'hybrid') return <HybridCheckPage />;
  if (devPage === 'accuracy') return <AccuracyPage />;
  return <ReadDocumentsPage />;
}

export function App() {
  useEffect(() => {
    // Anonymous sign-in: Firestore rules and the daily question limit are per user, without
    // asking anyone who they are.
    ensureAnonymousUser().catch((error: unknown) => {
      console.warn('Anonymous sign-in failed; MOH data will come from the copy in the app', error);
    });
  }, []);

  useEffect(() => {
    // Load everything reading and the maths need while online, so they keep working offline.
    const timer = window.setTimeout(() => {
      void warmPdfReader();
      void getBenchmarkRepository();
    }, 1500);
    return () => {
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <>
      <BrandBar />
      <OfflineNotice />
      <Page />
      <AppFooter />
    </>
  );
}
