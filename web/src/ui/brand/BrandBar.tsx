import { Lock } from 'lucide-react';
import './brand.css';

/** A rounded teal square with two ledger lines: a statement, reduced to a mark. */
function RecovaMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <rect width="24" height="24" rx="5" fill="var(--accent)" />
      <rect x="6" y="9" width="12" height="1.75" rx="0.875" fill="var(--on-accent)" />
      <rect x="6" y="13.5" width="8" height="1.75" rx="0.875" fill="var(--on-accent)" />
    </svg>
  );
}

export function BrandBar() {
  return (
    <header className="brand-bar">
      <a className="brand-bar__home" href="/">
        <RecovaMark />
        <span className="brand-bar__wordmark">Recova</span>
      </a>
      <span className="brand-bar__stamp">
        <Lock aria-hidden="true" size={14} strokeWidth={1.75} />
        Reads on your device
      </span>
    </header>
  );
}
