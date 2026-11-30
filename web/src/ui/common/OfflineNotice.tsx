import { WifiOff } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import './common.css';

function subscribe(listener: () => void): () => void {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

/** Says plainly what still works without a connection, and what does not. */
export function OfflineNotice() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine);
  if (online) return null;
  return (
    <p className="offline-notice" role="status">
      <WifiOff aria-hidden="true" size={16} strokeWidth={1.75} />
      You are offline. Reading your documents, the maths and the MOH benchmarks still work on this
      device. Questions to the cloud will need a connection.
    </p>
  );
}
