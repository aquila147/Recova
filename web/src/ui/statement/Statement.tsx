import type { Cents } from '../../calc/money';
import { formatDollars } from '../../calc/steps';
import type { WaterfallResult } from '../../calc/waterfall';
import { SEGMENTS } from './segments';
import { useCountUp } from './useCountUp';
import './statement.css';

function wholeDollars(amount: Cents): string {
  return formatDollars(amount).replace(/\.00$/, '');
}

/** The one hero number: cash, counting up once. The final value is what screen readers get. */
export function CashFigure({
  result,
  size,
}: {
  result: WaterfallResult;
  size: 'hero' | 'compact';
}) {
  const shown = useCountUp(result.segments.cash);
  return (
    <p className={`cash-figure cash-figure--${size}`}>
      <span className="cash-figure__label">You pay</span>
      <span className="cash-figure__amount figure" aria-hidden="true">
        {wholeDollars(shown)}
      </span>
      <span className="visually-hidden">{formatDollars(result.segments.cash)}</span>
      <span className="cash-figure__note">
        in cash, after {wholeDollars(result.segments.medisave)} from MediSave
      </span>
    </p>
  );
}

/** Who pays what, as one bar in settlement order. Segments grow in once. */
export function WaterfallBar({ result }: { result: WaterfallResult }) {
  const visible = SEGMENTS.filter((segment) => result.segments[segment.key] > 0);
  const summary = visible
    .map((segment) => `${segment.label} ${formatDollars(result.segments[segment.key])}`)
    .join(', ');
  return (
    <div
      className="waterfall-bar"
      role="img"
      aria-label={`Bill of ${formatDollars(result.grossBill)}: ${summary}`}
    >
      {visible.map((segment, index) => (
        <span
          key={segment.key}
          className="waterfall-bar__segment"
          style={{
            flexGrow: result.segments[segment.key],
            background: segment.colour,
            animationDelay: `${String(index * 60)}ms`,
          }}
        />
      ))}
    </div>
  );
}

/** The legend as statement lines, with dotted leaders to each amount. */
export function SegmentLedger({ result }: { result: WaterfallResult }) {
  return (
    <dl className="segment-ledger">
      {SEGMENTS.map((segment) => (
        <div
          key={segment.key}
          className={`segment-ledger__row${segment.key === 'cash' ? ' segment-ledger__row--cash' : ''}`}
        >
          <dt>
            <span
              className="segment-ledger__key"
              style={{ background: segment.colour }}
              aria-hidden="true"
            />
            {segment.label}
          </dt>
          <dd className="figure">{formatDollars(result.segments[segment.key])}</dd>
        </div>
      ))}
      <div className="segment-ledger__row segment-ledger__row--total">
        <dt>Total bill</dt>
        <dd className="figure">{formatDollars(result.grossBill)}</dd>
      </div>
    </dl>
  );
}
