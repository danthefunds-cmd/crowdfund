import { useId, useState } from 'react';
import { gambianMobile, PHONE_PLACEHOLDER } from '../lib';

/**
 * Input for a 9-digit Gambian mobile number. Shows what's wrong once the
 * person leaves the field (or when the form is submitted: showError), and
 * tidies a valid number into "+220 871 234 567" when they leave it.
 * The server checks it again.
 */
export default function PhoneField({ label, optional = false, value, onChange, showError = false, warning = '' }) {
  const id = useId();
  const [touched, setTouched] = useState(false);
  const { number, error } = gambianMobile(value);
  const visibleError = error && (touched || showError) ? error : '';
  const note = visibleError || warning;

  return (
    <div className="field phone-field">
      <label htmlFor={id} className="phone-label">
        {label}
        {optional && <span className="optional"> (optional)</span>}
      </label>
      <input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        maxLength={30}
        placeholder={PHONE_PLACEHOLDER}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          setTouched(true);
          if (number && number !== value) onChange(number);
        }}
        aria-invalid={visibleError ? true : undefined}
        aria-describedby={note ? `${id}-note` : undefined}
      />
      {note && (
        <p id={`${id}-note`} className={visibleError ? 'field-error' : 'field-warning'} role={visibleError ? 'alert' : undefined}>
          {note}
        </p>
      )}
    </div>
  );
}
