import { useEffect, useMemo, useRef, useState } from 'react';
import type { InferenceLabel } from '../../ai/inferenceLabel';
import { cloudGate } from '../../ai/tasks/cloudTasks';
import type { TospIndexEntry } from '../../data/schemas';
import { createTospSearchIndex } from '../../data/tospSearch';
import type { FieldValue } from '../../extraction/fields';
import { decideMatch, pickFromReply } from '../../flow/procedureMatch';
import { privacyReceipt } from '../../privacy/session';

export type MatchState =
  | { status: 'idle' }
  | { status: 'matching' }
  | {
      status: 'matched';
      where: 'printed' | 'device' | 'cloud';
      inference: InferenceLabel | null;
      note: string;
    };

/**
 * T4: when the quote printed no MOH code, match the procedure words on this device; only a close
 * call asks the cloud to choose among the five local candidates. Offline keeps the local match.
 */
export function useAutoMatch(
  index: readonly TospIndexEntry[],
  procedure: FieldValue,
  tospCode: FieldValue,
  onChoose: (code: string) => void,
): MatchState {
  const search = useMemo(() => createTospSearchIndex(index), [index]);
  const [state, setState] = useState<MatchState>({ status: 'idle' });
  const attempted = useRef<string | null>(null);

  useEffect(() => {
    const words = typeof procedure === 'string' ? procedure.trim() : '';
    if (typeof tospCode === 'string' || words === '' || index.length === 0) return;
    if (attempted.current === words) return;
    attempted.current = words;

    // Settle the match after this render, not during the effect itself.
    queueMicrotask(() => {
      const decision = decideMatch(null, search.search(words, 5));
      if (decision.kind === 'none') return;
      if (decision.kind === 'sure' || decision.kind === 'printed') {
        onChoose(decision.code);
        privacyReceipt.recordOnDeviceStep({
          task: 'T4 match (local)',
          label: 'Matched your procedure to its MOH code',
          detail: `${decision.code}: the on-device search was sure, so nothing was sent.`,
          engine: 'exact-code',
        });
        setState({
          status: 'matched',
          where: 'device',
          inference: null,
          note: 'Matched on this device.',
        });
        return;
      }
      if (!navigator.onLine) {
        onChoose(decision.fallbackCode);
        setState({
          status: 'matched',
          where: 'device',
          inference: null,
          note: 'Offline, so the best match on this device was used. Check it is right.',
        });
        return;
      }
      setState({ status: 'matching' });
      void cloudGate
        .sendToCloud({
          task: 'match-procedure',
          procedureWords: words.slice(0, 120),
          candidates: decision.candidates.map(({ entry }) => ({
            code: entry.code,
            description: entry.description.slice(0, 250),
            table: entry.table,
          })),
        })
        .then((outcome) => {
          const chosen =
            outcome.status === 'sent'
              ? pickFromReply(outcome.response.text, decision.candidates)
              : null;
          onChoose(chosen ?? decision.fallbackCode);
          setState(
            outcome.status === 'sent' && chosen !== null
              ? {
                  status: 'matched',
                  where: 'cloud',
                  inference: outcome.response.inference,
                  note: 'Chosen in the cloud from five close matches. Only the procedure words and codes were sent.',
                }
              : {
                  status: 'matched',
                  where: 'device',
                  inference: null,
                  note: 'The cloud could not choose, so the best match on this device was used. Check it is right.',
                },
          );
        })
        .catch((error: unknown) => {
          console.warn('Cloud procedure matching failed', error);
          onChoose(decision.fallbackCode);
          setState({
            status: 'matched',
            where: 'device',
            inference: null,
            note: 'The cloud could not be reached, so the best match on this device was used. Check it is right.',
          });
        });
    });
  }, [index, procedure, tospCode, search, onChoose]);

  return state;
}
