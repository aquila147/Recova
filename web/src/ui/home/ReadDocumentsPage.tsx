import { DocumentReaderPanel } from '../extraction/DocumentReaderPanel';
import './home.css';

/** Phase 4 preview: read the policy and the quote on this device and check every field. */
export function ReadDocumentsPage() {
  return (
    <main className="home">
      <header className="home__header">
        <h1>Know what you'll pay before surgery</h1>
        <p>
          Add your insurance policy and the hospital's estimate. Both are read here, on this device.
          Estimate only; not financial or medical advice.
        </p>
      </header>
      <div className="home__panels">
        <DocumentReaderPanel kind="policy" />
        <DocumentReaderPanel kind="quote" />
      </div>
    </main>
  );
}
