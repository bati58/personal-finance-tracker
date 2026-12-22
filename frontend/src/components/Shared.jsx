import { Component } from 'react';
import { RefreshCw } from 'lucide-react';

export function Brand() {
  return (
    <span className="brand">
      <img src="/mark.svg" alt="" width="36" height="36" />
      Folio
    </span>
  );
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

export function Field({ label, error, icon: Icon, children, ...input }) {
  return (
    <div className="field">
      <label htmlFor={input.id}>{label}</label>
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
