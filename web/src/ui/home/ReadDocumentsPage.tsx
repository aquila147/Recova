import { useRef } from 'react';
import { EstimateFlow } from '../flow/EstimateFlow';
import { Hero } from './Hero';
import './home.css';

/** Welcome, a worked example, then the guided three-step estimate. */
export function ReadDocumentsPage() {
  const flow = useRef<HTMLElement>(null);
  return (
    <main className="home">
      <Hero
        onStart={() => {
          flow.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          flow.current?.querySelector('h2')?.focus({ preventScroll: true });
        }}
      />
      <EstimateFlow ref={flow} />
    </main>
  );
}
