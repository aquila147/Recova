import { useId, useMemo, useState } from 'react';
import type { TospIndexEntry } from '../../data/schemas';
import { createTospSearchIndex } from '../../data/tospSearch';
import type { FieldValue } from '../../extraction/fields';
import { InferenceBadge } from '../common/InferenceBadge';
import { useAutoMatch } from './useAutoMatch';

/** Shows the MOH code the quote maps to, with an on-device search to choose another. */
export function ProcedureMatch({
  index,
  procedure,
  tospCode,
  onChoose,
}: {
  index: readonly TospIndexEntry[];
  procedure: FieldValue;
  tospCode: FieldValue;
  onChoose: (code: string) => void;
}) {
  const searchId = useId();
  const search = useMemo(() => createTospSearchIndex(index), [index]);
  const autoMatch = useAutoMatch(index, procedure, tospCode, onChoose);
  const [choosing, setChoosing] = useState(
    typeof tospCode !== 'string' && typeof procedure !== 'string',
  );
  const [query, setQuery] = useState(typeof procedure === 'string' ? procedure : '');
  const matched = index.find((entry) => entry.code === tospCode);
  const results = choosing && query.trim() !== '' ? search.search(query, 5) : [];

  return (
    <section className="procedure-match" aria-labelledby={`${searchId}-title`}>
      <h3 id={`${searchId}-title`} className="procedure-match__title">
        MOH procedure
      </h3>
      {autoMatch.status === 'matching' && (
        <p className="procedure-match__current" role="status">
          Close call between several codes; asking the cloud to choose…
        </p>
      )}
      {matched !== undefined && !choosing ? (
        <>
          <p className="procedure-match__current">
            <span className="figure">{matched.code}</span> {matched.description}{' '}
            <span className="procedure-match__table">table {matched.table}</span>
          </p>
          {autoMatch.status === 'matched' && (
            <p className="procedure-match__how">
              {autoMatch.inference !== null && <InferenceBadge inference={autoMatch.inference} />}
              {autoMatch.note}
            </p>
          )}
        </>
      ) : (
        <p className="procedure-match__current">
          No MOH code yet. Search for your procedure below.
        </p>
      )}
      {choosing ? (
        <div className="procedure-match__search">
          <label htmlFor={searchId}>Search procedures (runs on this device)</label>
          <input
            id={searchId}
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
          <ul className="procedure-match__results">
            {results.map(({ entry }) => (
              <li key={entry.code}>
                <button
                  type="button"
                  className="procedure-match__option"
                  onClick={() => {
                    onChoose(entry.code);
                    setChoosing(false);
                  }}
                >
                  <span className="figure">{entry.code}</span> {entry.description}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <button
          type="button"
          className="link-button"
          onClick={() => {
            setChoosing(true);
          }}
        >
          Not right? Choose another
        </button>
      )}
    </section>
  );
}
