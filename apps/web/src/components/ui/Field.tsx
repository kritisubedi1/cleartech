import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

interface FieldBits {
  label: string;
  hint?: string;
  error?: string | null;
  /** keeps the label for screen readers but hides it on screen */
  hideLabel?: boolean;
}

// label + hint + error wiring that every field shares
function useField(id: string | undefined, hint?: string, error?: string | null) {
  const auto = useId();
  const fieldId = id ?? auto;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return { fieldId, hintId, errorId, describedBy };
}

function Wrapper(props: {
  fieldId: string;
  label: string;
  hideLabel?: boolean;
  hint?: string;
  hintId?: string;
  error?: string | null;
  errorId?: string;
  children: ReactNode;
}) {
  return (
    <div className="field">
      <label htmlFor={props.fieldId} className={props.hideLabel ? 'sr-only' : 'field-label'}>
        {props.label}
      </label>
      {props.children}
      {props.hint && (
        <span id={props.hintId} className="field-hint">
          {props.hint}
        </span>
      )}
      {props.error && (
        <span id={props.errorId} className="field-error">
          {props.error}
        </span>
      )}
    </div>
  );
}

type InputProps = FieldBits & InputHTMLAttributes<HTMLInputElement>;

export function Input({ label, hint, error, hideLabel, id, className, ...rest }: InputProps) {
  const f = useField(id, hint, error);
  return (
    <Wrapper {...f} label={label} hideLabel={hideLabel} hint={hint} error={error}>
      <input
        id={f.fieldId}
        className={['input', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={f.describedBy}
        {...rest}
      />
    </Wrapper>
  );
}

type SelectProps = FieldBits & SelectHTMLAttributes<HTMLSelectElement>;

export function Select({
  label,
  hint,
  error,
  hideLabel,
  id,
  className,
  children,
  ...rest
}: SelectProps) {
  const f = useField(id, hint, error);
  return (
    <Wrapper {...f} label={label} hideLabel={hideLabel} hint={hint} error={error}>
      <select
        id={f.fieldId}
        className={['input', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={f.describedBy}
        {...rest}
      >
        {children}
      </select>
    </Wrapper>
  );
}

type TextareaProps = FieldBits & TextareaHTMLAttributes<HTMLTextAreaElement>;

export function Textarea({ label, hint, error, hideLabel, id, className, ...rest }: TextareaProps) {
  const f = useField(id, hint, error);
  return (
    <Wrapper {...f} label={label} hideLabel={hideLabel} hint={hint} error={error}>
      <textarea
        id={f.fieldId}
        className={['input', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={f.describedBy}
        {...rest}
      />
    </Wrapper>
  );
}

type CheckboxProps = { label: ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>;

export function Checkbox({ label, id, ...rest }: CheckboxProps) {
  const auto = useId();
  const fieldId = id ?? auto;
  return (
    <label className="checkbox" htmlFor={fieldId}>
      <input id={fieldId} type="checkbox" {...rest} />
      <span>{label}</span>
    </label>
  );
}
