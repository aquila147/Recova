import { formatDollars, formatWholeDollars } from '../../calc/steps';
import type { CompareCard } from '../../flow/compare';
import { MohDataNotice } from '../legal/MohDataNotice';

function difference(card: CompareCard): string {
  if (card.difference === null) return '';
  if (card.difference === 0) return 'Same as yours';
  const amount = formatDollars(Math.abs(card.difference));
  return card.difference < 0 ? `${amount} less than yours` : `${amount} more than yours`;
}

/** The same procedure under other choices, each re-run through the calculator. */
export function CompareCards({ cards }: { cards: readonly CompareCard[] }) {
  return (
    <section className="compare" aria-labelledby="compare-title">
      <h3 id="compare-title">Your options</h3>
      <ul className="compare__list">
        {cards.map((card) => (
          <li key={card.id} className="compare-card">
            <h4 className="compare-card__title">{card.title}</h4>
            {card.cash === null ? (
              <p className="compare-card__none">{card.detail}</p>
            ) : (
              <>
                <p className="compare-card__cash">
                  <span className="figure">{formatWholeDollars(card.cash)}</span> in cash
                </p>
                <p
                  className={`compare-card__difference${card.difference !== null && card.difference < 0 ? ' compare-card__difference--less' : ''}`}
                >
                  {difference(card)}
                </p>
                <p className="compare-card__detail">{card.detail}</p>
              </>
            )}
          </li>
        ))}
      </ul>
      <p className="benchmarks__fine">
        Public hospital doctors are treated as panel doctors, as most Shield plans do. Bills are
        split between ward and surgical charges in the same proportion as your quote. Not a
        recommendation to change hospital or plan.
      </p>
      <MohDataNotice />
    </section>
  );
}
