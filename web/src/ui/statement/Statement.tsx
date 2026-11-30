import type { Cents } from '../../calc/money';
import { formatDollars } from '../../calc/steps';
import type { WaterfallResult } from '../../calc/waterfall';
import { SEGMENTS, segmentLabel } from './segments';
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

// A segment gets its name drawn on the bar only when it has room (a fifth of the bar or more).
const LABEL_SHARE = 0.2;

/** Who pays what, as one bar in settlement order. Segments grow in once. */
export function WaterfallBar({
  result,
  labelled = false,
}: {
  result: WaterfallResult;
  labelled?: boolean;
}) {
  const visible = SEGMENTS.filter((segment) => result.segments[segment.key] > 0);
  const summary = visible
    .map((segment) => `${segment.label} ${formatDollars(result.segments[segment.key])}`)
    .join(', ');
  return (
    <div
      className={`waterfall-bar${labelled ? ' waterfall-bar--labelled' : ''}`}
      role="img"
      aria-label={`Bill of ${formatDollars(result.grossBill)}: ${summary}`}
    >
      {visible.map((segment, index) => {
        const share = result.segments[segment.key] / result.grossBill;
        return (
          <span
            key={segment.key}
            className={`waterfall-bar__segment ${segment.fill}${segment.darkFill ? ' waterfall-bar__segment--dark' : ''}`}
            style={{
              flexGrow: result.segments[segment.key],
              animationDelay: `${String(index * 60)}ms`,
            }}
          >
            {labelled && share >= LABEL_SHARE && (
              <span className="waterfall-bar__label" aria-hidden="true">
                {segment.short}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}

/** The legend as statement lines, with dotted leaders to each amount. */
export function SegmentLedger({
  result,
  hasShieldPlan,
}: {
  result: WaterfallResult;
  hasShieldPlan: boolean;
}) {
  return (
    <dl className="segment-ledger">
      {SEGMENTS.map((segment) => (
        <div
          key={segment.key}
          className={`segment-ledger__row${segment.key === 'cash' ? ' segment-ledger__row--cash' : ''}`}
        >
          <dt>
            <span className={`segment-ledger__key ${segment.fill}`} aria-hidden="true" />
            {segmentLabel(segment, hasShieldPlan)}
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
