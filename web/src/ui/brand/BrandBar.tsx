import { Lock } from 'lucide-react';
import { useState } from 'react';
import { ReceiptDrawer } from '../receipt/ReceiptDrawer';
import { useReceipt } from '../receipt/useReceipt';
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
  const [receiptOpen, setReceiptOpen] = useState(false);
  const { summary } = useReceipt();
  return (
    <header className="brand-bar">
      <a className="brand-bar__home" href="/">
        <RecovaMark />
        <span className="brand-bar__wordmark">Recova</span>
      </a>
      <button
        type="button"
        className="brand-bar__stamp"
        aria-haspopup="dialog"
        onClick={() => {
          setReceiptOpen(true);
        }}
      >
        <Lock aria-hidden="true" size={14} strokeWidth={1.75} />
        Reads on your device
        <span
          className="brand-bar__count figure"
          aria-label={`${String(summary.onDeviceSteps)} steps so far; open the privacy receipt`}
        >
          {summary.onDeviceSteps}
        </span>
      </button>
      <ReceiptDrawer
        open={receiptOpen}
        onClose={() => {
          setReceiptOpen(false);
        }}
      />
    </header>
  );
}
