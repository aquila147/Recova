import { useId, useState } from 'react';
import { QUESTION_LIMIT, SUGGESTED_QUESTIONS } from '../../ask/askLogic';
import type { WaterfallInput } from '../../calc/input';
import type { WaterfallResult } from '../../calc/waterfall';
import { InferenceBadge } from '../common/InferenceBadge';
import { useAsk } from './useAsk';
import './ask.css';

/** Plain-English questions about the estimate, answered in the cloud from anonymous figures. */
export function AskPanel({
  input,
  result,
  tospCode,
}: {
  input: WaterfallInput;
  result: WaterfallResult;
  tospCode: string;
}) {
  const id = useId();
  const { online, messages, ask, remaining } = useAsk(input, result, tospCode);
  const [draft, setDraft] = useState('');
  const waiting = messages.some((message) => message.status === 'waiting');
  const disabled = !online || waiting;

  return (
    <section className="ask" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>Ask about your estimate</h3>
      <p className="ask__privacy">
        Answered in the cloud. Only your estimate's anonymous figures and your question are sent;
        you can see the exact bytes in the privacy receipt.
      </p>
      {!online && (
        <p className="ask__offline" role="status">
          Questions need a connection. Everything else on this page still works offline.
        </p>
      )}
      <div className="ask__suggestions">
        {SUGGESTED_QUESTIONS.map((question) => (
          <button
            key={question}
            type="button"
            className="ask__suggestion"
            disabled={disabled}
            onClick={() => void ask(question)}
          >
            {question}
          </button>
        ))}
      </div>

      {messages.length > 0 && (
        <ol className="ask__conversation" aria-live="polite">
          {messages.map((message) => (
            <li key={message.id} className={`ask__turn ask__turn--${message.status}`}>
              <p className="ask__question">{message.question}</p>
              {message.status === 'waiting' ? (
                <p className="ask__answer ask__answer--waiting">Asking…</p>
              ) : (
                <>
                  <p className="ask__answer">{message.answer}</p>
                  {message.inference !== null && <InferenceBadge inference={message.inference} />}
                  {message.fromCache && (
                    <span className="ask__cached">Saved answer, nothing sent</span>
                  )}
                </>
              )}
            </li>
          ))}
        </ol>
      )}

      <form
        className="ask__form"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.trim() === '') return;
          void ask(draft);
          setDraft('');
        }}
      >
        <label htmlFor={`${id}-question`}>Your question</label>
        <textarea
          id={`${id}-question`}
          rows={3}
          maxLength={QUESTION_LIMIT}
          value={draft}
          disabled={!online}
          onChange={(event) => {
            setDraft(event.target.value);
          }}
        />
        <div className="ask__form-footer">
          <span className="ask__count figure">
            {draft.length}/{QUESTION_LIMIT} · {remaining} of 10 questions left today
          </span>
          <button
            type="submit"
            className="button button--primary"
            disabled={disabled || draft.trim() === ''}
          >
            Ask
          </button>
        </div>
      </form>
    </section>
  );
}
