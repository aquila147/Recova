import { useCallback, useEffect, useState } from 'react';
import type { HybridAnswer } from '../../ai/hybridModel';
import { hasPromptApi } from '../../ai/onDeviceSupport';
import { prepareHelloModel, runHelloHybrid } from '../../ai/tasks/helloHybrid';
import { ensureAnonymousUser } from '../../firebase';

export type AuthState =
  | { status: 'signing-in' }
  | { status: 'signed-in'; uid: string }
  | { status: 'error'; message: string };

export type RunState =
  | { status: 'idle' }
  | { status: 'preparing'; progress: number }
  | { status: 'generating' }
  | { status: 'done'; answer: HybridAnswer }
  | { status: 'error'; message: string };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function useHybridCheck() {
  const [auth, setAuth] = useState<AuthState>({ status: 'signing-in' });
  const [run, setRun] = useState<RunState>({ status: 'idle' });

  useEffect(() => {
    let active = true;
    ensureAnonymousUser().then(
      (user) => {
        if (active) setAuth({ status: 'signed-in', uid: user.uid });
      },
      (error: unknown) => {
        if (active) setAuth({ status: 'error', message: errorMessage(error) });
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const start = useCallback(async () => {
    try {
      setRun({ status: 'preparing', progress: 0 });
      await prepareHelloModel((progress) => {
        setRun({ status: 'preparing', progress });
      });
      setRun({ status: 'generating' });
      const answer = await runHelloHybrid();
      setRun({ status: 'done', answer });
    } catch (error: unknown) {
      setRun({ status: 'error', message: errorMessage(error) });
    }
  }, []);

  return { auth, run, start, promptApiPresent: hasPromptApi() };
}
