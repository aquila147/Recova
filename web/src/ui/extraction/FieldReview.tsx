import type { FieldValue } from '../../extraction/fields';
import type { DocumentReading } from '../../extraction/readDocument';
import { InferenceBadge } from '../common/InferenceBadge';
import { FieldRow } from './FieldRow';

/** What was read, as an editable ledger, with where it was read and anything left to fill in. */
export function FieldReview({
  reading,
  values,
  onChange,
}: {
  reading: DocumentReading;
  values: Record<string, FieldValue>;
  onChange: (key: string, value: FieldValue) => void;
}) {
  const { extraction, scrub } = reading;
  const required = extraction.fields.filter((field) => field.spec.optional !== true);
  const missing = required.filter((field) => values[field.spec.key] === null).length;
  return (
    <section className="field-review" aria-label="What we read">
      <header className="field-review__header">
        {extraction.mode === 'on-device' ? (
          <InferenceBadge inference={extraction.inference} />
        ) : (
          <p className="field-review__manual" role="status">
            {extraction.reason}
          </p>
        )}
        <p className="field-review__summary">
          {missing === 0
            ? 'Every field is filled. Check each one against your document.'
            : `${String(missing)} of ${String(required.length)} key fields need you.`}
        </p>
      </header>
      {scrub !== null && scrub.findings.length > 0 && (
        <p className="field-review__privacy">
          Before reading, {String(scrub.findings.length)} personal details (such as your name and
          NRIC) were hidden on this device.
          {extraction.mode === 'on-device' && scrub.status === 'regex-only' && ` ${scrub.reason}`}
        </p>
      )}
      <div className="field-review__ledger">
        {extraction.fields.map((field) => (
          <FieldRow
            key={field.spec.key}
            field={field}
            value={values[field.spec.key] ?? null}
            showSource={extraction.mode === 'on-device'}
            onChange={(value) => {
              onChange(field.spec.key, value);
            }}
          />
        ))}
      </div>
    </section>
  );
}
