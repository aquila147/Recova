import { useCallback, useState, useSyncExternalStore } from 'react';
import type { InferenceLabel } from '../../ai/inferenceLabel';
import { cloudGate } from '../../ai/tasks/cloudTasks';
import {
  answerCacheKey,
  buildQuestionPayload,
  DAILY_QUESTION_LIMIT,
  finaliseAnswer,
  questionsUsed,
  recordQuestionUsed,
  type SimpleStorage,
} from '../../ask/askLogic';
import type { WaterfallInput } from '../../calc/input';
import type { WaterfallResult } from '../../calc/waterfall';
import { auth } from '../../firebase';
import { privacyReceipt } from '../../privacy/session';

export interface AskMessage {
  id: number;
  question: string;
  status: 'waiting' | 'answered' | 'refused';
  answer: string;
  inference: InferenceLabel | null;
  fromCache: boolean;
}

/** localStorage when the browser allows it; a memory stand-in otherwise (private windows). */
function browserStorage(): SimpleStorage {
  try {
    const probe = '__recova_probe__';
    localStorage.setItem(probe, probe);
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    const memory = new Map<string, string>();
    return {
      getItem: (key) => memory.get(key) ?? null,
      setItem: (key, value) => memory.set(key, value),
    };
  }
}

const storage = browserStorage();

function subscribeOnline(listener: () => void): () => void {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

/** T6 conversation: anonymous payloads through the gate, a daily limit, cached suggestions. */
export function useAsk(input: WaterfallInput, result: WaterfallResult, tospCode: string) {
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine);
  const [messages, setMessages] = useState<AskMessage[]>([]);
  const userId = auth.currentUser?.uid ?? 'signed-out';
  const [used, setUsed] = useState(() => questionsUsed(storage, userId));

  const update = (id: number, change: Partial<AskMessage>) => {
    setMessages((current) =>
      current.map((message) => (message.id === id ? { ...message, ...change } : message)),
    );
  };

  const ask = useCallback(
    async (question: string) => {
      const id = Date.now();
      const payload = buildQuestionPayload(input, result, tospCode, question);
      setMessages((current) => [
        ...current,
        {
          id,
          question: payload.question,
          status: 'waiting',
          answer: '',
          inference: null,
          fromCache: false,
        },
      ]);

      const cacheKey = answerCacheKey(payload);
      const cached = cacheKey === null ? null : storage.getItem(cacheKey);
      if (cached !== null) {
        privacyReceipt.recordOnDeviceStep({
          task: 'T6 cached answer',
          label: 'Answered a suggested question from a saved answer',
          detail:
            'The same question was answered before for the same anonymous parameters, so nothing was sent.',
          engine: 'exact-code',
        });
        update(id, { status: 'answered', answer: cached, fromCache: true });
        return;
      }
      if (questionsUsed(storage, userId) >= DAILY_QUESTION_LIMIT) {
        update(id, {
          status: 'refused',
          answer: `You have asked ${String(DAILY_QUESTION_LIMIT)} questions today, the daily limit. Suggested questions still work, and the limit resets tomorrow.`,
        });
        return;
      }
      try {
        const outcome = await cloudGate.sendToCloud(payload);
        if (outcome.status === 'blocked') {
          update(id, {
            status: 'refused',
            answer: `Not sent: ${outcome.reason}. Remove any personal details and ask again; nothing left this device.`,
          });
          return;
        }
        recordQuestionUsed(storage, userId);
        setUsed(questionsUsed(storage, userId));
        const answer = finaliseAnswer(outcome.response.text);
        if (cacheKey !== null) storage.setItem(cacheKey, answer);
        update(id, { status: 'answered', answer, inference: outcome.response.inference });
      } catch (error: unknown) {
        update(id, {
          status: 'refused',
          answer: `The cloud did not answer (${error instanceof Error ? error.message : String(error)}). Try again in a moment.`,
        });
      }
    },
    [input, result, tospCode, userId],
  );

  return { online, messages, ask, remaining: Math.max(DAILY_QUESTION_LIMIT - used, 0) };
}
