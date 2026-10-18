import type { ButtonHTMLAttributes } from 'react';
import { Link, type LinkProps } from 'react-router-dom';

type Variant = 'primary' | 'secondary' | 'danger';
type Size = 'sm' | 'md';

function classes(variant: Variant, size: Size, extra?: string) {
  return ['btn', `btn-${variant}`, size === 'sm' && 'btn-sm', extra].filter(Boolean).join(' ');
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  /** shows the text and disables the button while something is saving */
  busy?: boolean;
  busyText?: string;
}

// type defaults to "button" so a button inside a form doesn't submit by accident
export function Button({
  variant = 'secondary',
  size = 'md',
  busy = false,
  busyText,
  type = 'button',
  disabled,
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={classes(variant, size, className)}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      {busy && busyText ? busyText : children}
    </button>
  );
}

interface LinkButtonProps extends LinkProps {
  variant?: Variant;
  size?: Size;
}

// a link that looks like a button, for "go somewhere" actions
export function LinkButton({
  variant = 'secondary',
  size = 'md',
  className,
  ...rest
}: LinkButtonProps) {
  return <Link className={classes(variant, size, className)} {...rest} />;
}
