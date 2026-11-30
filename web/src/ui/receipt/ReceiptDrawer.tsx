import { Cloud, Lock, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { DeviceEngine, TimelineItem } from '../../privacy/receipt';
import { useReceipt } from './useReceipt';
import './receipt.css';

const ENGINE_TEXT: Record<DeviceEngine, string> = {
  'on-device-model': 'Gemini Nano, on this device',
  patterns: 'Pattern matching, on this device',
  'exact-code': 'Exact code, on this device',
};

function time(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-SG', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function Row({ item }: { item: TimelineItem }) {
  if (item.kind === 'device') {
    const { step } = item;
    return (
      <li className="receipt-row">
        <span className="receipt-row__time figure">{time(step.at)}</span>
        <div className="receipt-row__body">
          <p className="receipt-row__label">{step.label}</p>
          <span className="receipt-badge receipt-badge--device">
            <Lock aria-hidden="true" size={12} strokeWidth={2} />
            {ENGINE_TEXT[step.engine]}
          </span>
          <p className="receipt-row__detail">{step.detail}</p>
        </div>
      </li>
    );
  }
  const { entry } = item;
  return (
    <li className="receipt-row receipt-row--cloud">
      <span className="receipt-row__time figure">{time(entry.at)}</span>
      <div className="receipt-row__body">
        <p className="receipt-row__label">
          {entry.outcome === 'sent' ? 'Sent to the cloud' : 'Blocked before sending'}
        </p>
        <span
          className={`receipt-badge receipt-badge--${entry.outcome === 'sent' ? 'cloud' : 'blocked'}`}
        >
          <Cloud aria-hidden="true" size={12} strokeWidth={2} />
          {entry.task}, {entry.bytes} bytes
        </span>
        {entry.reason !== null && <p className="receipt-row__detail">{entry.reason}</p>}
        <pre className="receipt-row__json">{entry.payloadJson}</pre>
      </div>
    </li>
  );
}

/** Everything Recova did with your documents, and the exact bytes of anything that left. */
export function ReceiptDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { timeline, summary } = useReceipt();

  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog ref={dialog} className="receipt" aria-labelledby="receipt-title" onClose={onClose}>
      <header className="receipt__header">
        <h2 id="receipt-title">Privacy receipt</h2>
        <button
          type="button"
          className="receipt__close"
          onClick={onClose}
          aria-label="Close the privacy receipt"
        >
          <X aria-hidden="true" size={20} strokeWidth={1.75} />
        </button>
      </header>
      <p className="receipt__summary">
        <span className="figure">{summary.onDeviceSteps}</span> steps on this device ·{' '}
        <span className="figure">{summary.cloudCalls}</span> sent to the cloud ·{' '}
        <span className="figure">{summary.personalFieldsSent}</span> personal details shared
      </p>
      {timeline.length === 0 ? (
        <p className="receipt__empty">
          Nothing has run yet. Each step appears here as it happens, with anything that leaves this
          device shown byte for byte.
        </p>
      ) : (
        <ol className="receipt__timeline">
          {timeline.map((item) => (
            <Row key={item.kind === 'device' ? item.step.id : item.entry.id} item={item} />
          ))}
        </ol>
      )}
      <footer className="receipt__footer">
        <p>
          Kept in this tab only and gone when you close it. Recova also asks Firebase for an
          anonymous sign-in and an App Check token; neither carries anything from your documents.
        </p>
      </footer>
    </dialog>
  );
}
