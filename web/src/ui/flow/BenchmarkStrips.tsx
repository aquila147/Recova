import type { FeeCheck } from '../../benchmarks/feeCheck';
import { formatDollars, formatWholeDollars } from '../../calc/steps';
import type { BillFile } from '../../data/schemas';
import { MohDataNotice } from '../legal/MohDataNotice';
import type { FeeAnalysis } from './useResultAnalysis';

const VERDICT_TEXT = { below: 'Below', within: 'Within', above: 'Above' } as const;

function Strip({ check }: { check: FeeCheck }) {
  if (check.range === null || check.verdict === null) {
    return (
      <li className="benchmark-strip">
        <span className="benchmark-strip__label">{check.label}</span>
        <span className="benchmark-strip__amount figure">{formatDollars(check.quoted)}</span>
        <span className="benchmark-strip__note">MOH publishes no benchmark for this fee.</span>
      </li>
    );
  }
  const { min, max } = check.range;
  // Track from 70% of the lowest to 115% of the highest value, so the marker always fits.
  const low = Math.min(min, check.quoted) * 0.7;
  const high = Math.max(max, check.quoted) * 1.15;
  const at = (value: number) => `${String(((value - low) / (high - low)) * 100)}%`;
  return (
    <li className={`benchmark-strip benchmark-strip--${check.verdict}`}>
      <span className="benchmark-strip__label">{check.label}</span>
      <span className="benchmark-strip__amount figure">{formatDollars(check.quoted)}</span>
      <span className="benchmark-strip__track" aria-hidden="true">
        <span
          className="benchmark-strip__range"
          style={{ left: at(min), width: `calc(${at(max)} - ${at(min)})` }}
        />
        <span className="benchmark-strip__marker" style={{ left: at(check.quoted) }} />
      </span>
      <span className="benchmark-strip__note">
        <strong>{VERDICT_TEXT[check.verdict]}</strong> MOH's range of {formatWholeDollars(min)} to{' '}
        {formatWholeDollars(max)}, including GST
      </span>
    </li>
  );
}

/** Each fee on the quote against MOH's benchmark, then MOH's typical bills at other hospitals. */
export function BenchmarkStrips({
  fees,
  bill,
}: {
  fees: FeeAnalysis | null;
  bill: BillFile | null;
}) {
  const hospitals =
    bill?.hospitals.filter((row) => row.careSetting === 'inpatient').slice(0, 6) ?? [];
  return (
    <section className="benchmarks" aria-labelledby="benchmarks-title">
      <h3 id="benchmarks-title">Your fees against MOH benchmarks</h3>
      {fees === null ? (
        <p className="benchmarks__loading" role="status">
          Checking each fee…
        </p>
      ) : (
        <ul className="benchmarks__list">
          {fees.checks.map((check) => (
            <Strip key={check.line} check={check} />
          ))}
        </ul>
      )}
      {hospitals.length > 0 && (
        <>
          <h4>Typical total bill at other hospitals</h4>
          <dl className="segment-ledger">
            {hospitals.map((row) => (
              <div
                key={`${row.hospital}-${row.sector}-${row.ward ?? ''}`}
                className="segment-ledger__row"
              >
                <dt>
                  {row.hospital},{' '}
                  {row.sector === 'private'
                    ? 'private'
                    : row.sector === 'public-subsidised'
                      ? 'subsidised'
                      : 'unsubsidised'}
                  {row.ward === null ? '' : ` ${row.ward}`}
                </dt>
                <dd className="figure">{formatWholeDollars(Math.round(row.bill.median * 100))}</dd>
              </div>
            ))}
          </dl>
          <p className="benchmarks__fine">
            Median bills for {bill?.tospCode}, 1 Jan to 31 Dec 2023, before insurance, including
            GST.
          </p>
        </>
      )}
      <MohDataNotice />
    </section>
  );
}
