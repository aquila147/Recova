import { BrandBar } from './brand/BrandBar';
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
  return (
    <>
      <BrandBar />
      <Page />
      <AppFooter />
    </>
  );
}
