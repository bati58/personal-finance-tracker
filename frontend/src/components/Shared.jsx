import { Eye, EyeOff, LockKeyhole, RefreshCw } from 'lucide-react';
import { Component, useState } from 'react';

export function Brand() {
  return (
    <span className="brand">
      <img src="/mark.svg" alt="" width="36" height="36" />
      Folio
    </span>
  );
}

export function Avatar({ name }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join('');
  return <span className="avatar" aria-hidden="true" data-initials={initials.toUpperCase()} />;
}

export function Feedback({ error, retry, children }) {
  if (error)
    return (
      <div className="error" role="alert">
        {error}{' '}
        {retry && (
          <button className="text-button" type="button" onClick={retry}>
            Retry
          </button>
        )}
      </div>
    );
  return (
    <div className="loading" role="status">
      <span className="spinner" />
      {children || 'Loading…'}
    </div>
  );
}

export function Field({ label, labelAction, error, icon: Icon, children, ...input }) {
  return (
    <div className="field">
      <div className="row">
        <label htmlFor={input.id}>{label}</label>
        {labelAction}
      </div>
      <div className="input-wrap">
        {Icon && <Icon className="field-icon" size={18} aria-hidden />}
        <input
          aria-invalid={!!error}
          aria-describedby={error ? `${input.id}-error` : undefined}
          {...input}
        />
        {children}
      </div>
      {error && (
        <span className="field-error" id={`${input.id}-error`}>
          {error}
        </span>
      )}
    </div>
  );
}

export function passwordError(password, { existing = false } = {}) {
  if (password.length < 8) return 'Enter at least 8 characters.';
  if (!existing && new TextEncoder().encode(password).length > 72) {
    return 'Choose a shorter password (maximum 72 UTF-8 bytes).';
  }
}

export function PasswordField({ label, ...props }) {
  const [visible, setVisible] = useState(false);
  return (
    <Field
      label={label}
      {...props}
      icon={LockKeyhole}
      type={visible ? 'text' : 'password'}
      required
      maxLength={128}
    >
      <button
        type="button"
        className="reveal icon-button"
        disabled={props.disabled}
        aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
        onClick={() => setVisible(!visible)}
      >
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </Field>
  );
}

export class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="center">
        <h1>Something went wrong</h1>
        <button className="primary" type="button" onClick={() => window.location.reload()}>
          <RefreshCw size={17} /> Reload tracker
        </button>
      </main>
    );
  }
}
