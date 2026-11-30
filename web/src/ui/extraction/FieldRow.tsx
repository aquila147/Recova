import { useId } from 'react';
import type { ExtractedField } from '../../extraction/extractDocument';
import type { FieldValue } from '../../extraction/fields';
import { readFieldValue } from '../../extraction/values';

const STATUS_NOTE: Record<ExtractedField['status'], string | null> = {
  found: null,
  missing: 'Not in your document. Please add it.',
  'not-in-document':
    'The value we read is not in your document, so we left it blank. Please add it.',
  unreadable: 'We could not read this. Please add it.',
};

function displayValue(field: ExtractedField, value: FieldValue): string {
  if (value === null) return '';
  if (field.spec.kind === 'money' && typeof value === 'number') {
    return value.toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (field.spec.kind === 'rate' && typeof value === 'number')
    return String(Math.round(value * 10000) / 100);
  return String(value);
}

function FieldInput({
  field,
  value,
  inputId,
  describedBy,
  onChange,
}: {
  field: ExtractedField;
  value: FieldValue;
  inputId: string;
  describedBy: string | undefined;
  onChange: (value: FieldValue) => void;
}) {
  const { spec } = field;
  const common = {
    id: inputId,
    'aria-describedby': describedBy,
    className: 'field-row__input figure',
  };
  if (spec.kind === 'boolean' || spec.kind === 'enum') {
    const options = spec.kind === 'boolean' ? ['true', 'false'] : (spec.options ?? []);
    return (
      <select
        {...common}
        value={value === null ? '' : String(value)}
        onChange={(event) => {
          onChange(
            event.target.value === '' ? null : (readFieldValue(spec, event.target.value) ?? null),
          );
        }}
      >
        <option value="">Not set</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option === 'true'
              ? 'Yes'
              : option === 'false'
                ? 'No'
                : (spec.optionLabels?.[option] ?? option)}
          </option>
        ))}
      </select>
    );
  }
  const numeric = spec.kind === 'money' || spec.kind === 'rate' || spec.kind === 'integer';
  return (
    <span className="field-row__value">
      {spec.kind === 'money' && <span aria-hidden="true">S$</span>}
      <input
        {...common}
        type={spec.kind === 'date' ? 'date' : 'text'}
        inputMode={numeric ? 'decimal' : undefined}
        defaultValue={displayValue(field, value)}
        onBlur={(event) => {
          const raw =
            spec.kind === 'rate' && event.target.value !== ''
              ? `${event.target.value}%`
              : event.target.value;
          onChange(readFieldValue(spec, raw) ?? null);
        }}
      />
      {spec.kind === 'rate' && <span aria-hidden="true">%</span>}
    </span>
  );
}

/** One ledger line: label on the left, the value (editable) on the right. */
export function FieldRow({
  field,
  value,
  showSource,
  onChange,
}: {
  field: ExtractedField;
  value: FieldValue;
  /** Per-row source notes only help when the model and patterns both contributed. */
  showSource: boolean;
  onChange: (value: FieldValue) => void;
}) {
  const inputId = useId();
  const noteId = useId();
  const note =
    value === null
      ? field.spec.optional === true && field.status === 'missing'
        ? 'Not in your document. Leave it blank if it does not apply.'
        : (STATUS_NOTE[field.status] ?? STATUS_NOTE.missing)
      : null;
  return (
    <div
      className={`field-row field-row--${field.spec.kind}${value === null && field.spec.optional !== true ? ' field-row--empty' : ''}`}
    >
      <label htmlFor={inputId} className="field-row__label">
        {field.spec.label}
      </label>
      <FieldInput
        field={field}
        value={value}
        inputId={inputId}
        describedBy={note === null ? undefined : noteId}
        onChange={onChange}
      />
      {note !== null && (
        <p id={noteId} className="field-row__note">
          {note}
        </p>
      )}
      {showSource && value !== null && field.source === 'pattern' && (
        <p className="field-row__source">Taken from a labelled line in your document.</p>
      )}
    </div>
  );
}
