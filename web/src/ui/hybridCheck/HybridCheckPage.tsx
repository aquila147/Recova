import { InferenceBadge } from '../common/InferenceBadge';
import { useHybridCheck, type AuthState, type RunState } from './useHybridCheck';

function describeAuth(auth: AuthState): string {
  switch (auth.status) {
    case 'signing-in':
      return 'Signing in anonymously…';
    case 'signed-in':
      return `Signed in anonymously (${auth.uid.slice(0, 8)}…)`;
    case 'error':
      return `Anonymous sign-in failed: ${auth.message}`;
  }
}

function RunResult({ run }: { run: RunState }) {
  switch (run.status) {
    case 'idle':
      return null;
    case 'preparing':
      return (
        <p role="status">
          Preparing the on-device model… {Math.round(run.progress * 100)}%
          <progress value={run.progress} max={1} />
        </p>
      );
    case 'generating':
      return <p role="status">Waiting for the model…</p>;
    case 'done':
      return (
        <figure>
          <InferenceBadge inference={run.answer.inference} />
          <blockquote>{run.answer.text}</blockquote>
        </figure>
      );
    case 'error':
      return (
        <p role="alert">
          The call failed: {run.message}. Check the App Check debug token is registered, then try
          again.
        </p>
      );
  }
}

/** Phase 0 developer page: proves Firebase AI Logic hybrid inference works end to end. */
export function HybridCheckPage() {
  const { auth, run, start, promptApiPresent } = useHybridCheck();
  const busy = run.status === 'preparing' || run.status === 'generating';

  return (
    <main className="check">
      <h1>Recova · hybrid inference check</h1>
      <dl>
        <dt>Auth</dt>
        <dd>{describeAuth(auth)}</dd>
        <dt>Chrome Prompt API</dt>
        <dd>
          {promptApiPresent
            ? 'Present: PREFER_ON_DEVICE should answer on this device.'
            : 'Not found: PREFER_ON_DEVICE will fall back to the cloud.'}
        </dd>
        <dt>Mode</dt>
        <dd>PREFER_ON_DEVICE</dd>
      </dl>
      <button type="button" onClick={() => void start()} disabled={busy}>
        Run hybrid check
      </button>
      <RunResult run={run} />
    </main>
  );
}
