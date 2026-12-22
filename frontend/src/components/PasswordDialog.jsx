import { useState } from 'react';
import Dialog from '@mui/material/Dialog';
import { KeyRound, Mail, ShieldCheck, X } from 'lucide-react';
import { errorMessage, request } from '../api';
import { Field, PasswordField } from './Shared';

export default function PasswordDialog({ reset = false, email, onClose, onSuccess }) {
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const title = reset ? 'Reset password' : 'Change password';

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const { confirmPassword, ...data } = Object.fromEntries(new FormData(event.currentTarget));
    const issues = {};
    if (data.newPassword.length < 8) issues.newPassword = 'Enter at least 8 characters.';
    if (new TextEncoder().encode(data.newPassword).length > 72) {
      issues.newPassword = 'Choose a shorter password (maximum 72 UTF-8 bytes).';
    }
    if (data.currentPassword === data.newPassword) issues.newPassword = 'Choose a different password.';
    if (confirmPassword !== data.newPassword) issues.confirmPassword = 'Passwords do not match.';
    if (reset && !/^[A-Za-z0-9_-]{32}$/.test(data.code.trim())) {
      issues.code = 'Enter the 32-character reset code.';
    }
    setErrors(issues);
    if (Object.keys(issues).length) return;
    setBusy(true);
    try {
      await request(reset ? '/auth/reset-password' : '/auth/password', {
        method: reset ? 'POST' : 'PUT',
        data
      });
      onSuccess('Password updated. Sign in with your new password.');
    } catch (error) {
      const fields = Object.entries(error.fields || {}).map(([key, list]) => [key, list[0]]);
      setErrors(fields.length ? Object.fromEntries(fields) : { form: errorMessage(error) });
      setBusy(false);
    }
  }

  const password = (name, label) => (
    <PasswordField
      id={name}
      name={name}
      label={label}
      placeholder={name === 'newPassword' ? 'At least 8 characters' : label}
      autoComplete={name === 'currentPassword' ? 'current-password' : 'new-password'}
      error={errors[name]}
      disabled={busy}
    />
  );

  return (
    <Dialog
      open
      onClose={busy ? undefined : onClose}
      aria-labelledby="password-title"
      fullWidth
      maxWidth="xs"
      slotProps={{ paper: { className: 'dialog-paper' } }}
    >
      <form
        className="editor password-form"
        onSubmit={submit}
        onChange={(event) => {
          setErrors({ ...errors, form: '', [event.target.name]: '' });
        }}
      >
        <div className="row">
          <h2 id="password-title">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            className="icon-button"
            onClick={onClose}
            disabled={busy}
          >
            <X />
          </button>
        </div>
        {reset ? (
          <>
            <p>Enter your email and a one-time code. Codes expire in 15 minutes.</p>
            <details className="code-help">
              <summary>How do I get a reset code?</summary>
              <p>Ask your administrator or run this in the project folder.</p>
              <code>npm --prefix backend run password:code</code>
              <p>Enter your email when prompted.</p>
            </details>
            <Field
              label="Email address"
              name="email"
              id="resetEmail"
              icon={Mail}
              type="email"
              defaultValue={email}
              autoComplete="email"
              required
              maxLength={254}
              error={errors.email}
              disabled={busy}
            />
            <Field
              label="Reset code"
              name="code"
              id="code"
              icon={KeyRound}
              type="text"
              autoComplete="one-time-code"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Paste your reset code"
              required
              error={errors.code}
              disabled={busy}
            />
          </>
        ) : (
          <>
            <p>Changing your password will sign you out on all devices.</p>
            <input readOnly hidden autoComplete="username" value={email} />
            {password('currentPassword', 'Current password')}
          </>
        )}
        {password('newPassword', 'New password')}
        {password('confirmPassword', 'Confirm new password')}
        {errors.form && (
          <div className="error" role="alert">
            {errors.form}
          </div>
        )}
        <div className="actions">
          <button className="secondary" type="button" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={busy}>
            <ShieldCheck size={17} />
            {busy ? 'Saving…' : title}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
