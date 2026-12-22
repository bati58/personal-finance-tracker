import { lazy, Suspense, useState } from 'react';
import { ArrowRight, Mail, UserRound } from 'lucide-react';
import { errorMessage, request } from '../api';
import { personalApp } from '../config';
import { Brand, Field, Feedback, PasswordField } from './Shared';
import ThemeToggle from './ThemeToggle';

const PasswordDialog = lazy(() => import('./PasswordDialog'));

export default function AuthForm({ onAuthSuccess, notice }) {
  const preview = import.meta.env.VITE_LOCAL_DEMO === 'true';
  const [register, setRegister] = useState(() => !preview && window.location.hash === '#register');
  const [recoveryEmail, setRecoveryEmail] = useState(null);
  const [success, setSuccess] = useState('');
  const [resetCount, setResetCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    data.email = data.email.trim();
    const issues = {};
    if (register && data.name.trim().length < 2) issues.name = 'Enter at least two characters.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) issues.email = 'Enter a valid email address.';
    if (data.password.length < 8) issues.password = 'Enter at least 8 characters.';
    if (register && new TextEncoder().encode(data.password).length > 72) {
      issues.password = 'Choose a shorter password (maximum 72 UTF-8 bytes).';
    }
    setErrors(issues);
    if (Object.keys(issues).length) return;
    setBusy(true);
    try {
      const result = await request(register ? '/auth/register' : '/auth/login', {
        method: 'POST',
        data
      });
      onAuthSuccess(result.data.user);
    } catch (error) {
      const fields = Object.entries(error.fields || {}).map(([key, messages]) => [key, messages[0]]);
      setErrors(fields.length ? Object.fromEntries(fields) : { form: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  function switchMode() {
    if (window.location.hash === '#register')
      window.history.replaceState(null, '', window.location.pathname);
    setRegister(!register);
    setErrors({});
    setSuccess('');
  }

  async function openSample() {
    setBusy(true);
    setErrors({});
    try {
      const result = await request('/sample', { method: 'POST' });
      onAuthSuccess(result.data.user);
    } catch (error) {
      setErrors({ form: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-layout">
      <ThemeToggle />
      <div className="landscape">
        <Brand />
        <div className="tagline">
          A clearer view of
          <br />
          <em>your money.</em>
        </div>
        <img className="scene" src="/lake.svg" alt="" />
      </div>
      <section className="auth-side" aria-labelledby="auth-title">
        <div className="auth-content">
          <h1 id="auth-title">
            {preview ? 'Temporary preview' : register ? 'Create your account' : 'Welcome back'}
          </h1>
          <p>
            {preview
              ? 'Preview entries disappear when the demo stops. Use the personal tracker to keep your records.'
              : register
                ? 'Start tracking your income and expenses.'
                : 'Log in to your personal finance tracker.'}
          </p>
          {preview && (
            <div className="demo-note">
              <a className="link" href={personalApp}>
                Open personal tracker
              </a>
              <button className="text-button" type="button" onClick={openSample} disabled={busy}>
                Explore sample account
              </button>
            </div>
          )}
          {(success || notice) && !register && (
            <p className="auth-notice" role="status">
              {success || notice}
            </p>
          )}
          <form
            key={String(register)}
            onSubmit={submit}
            noValidate
            onChange={(event) => setErrors({ ...errors, form: '', [event.target.name]: '' })}
          >
            {register && (
              <Field
                label="Full name"
                id="name"
                name="name"
                icon={UserRound}
                placeholder="Your name"
                required
                autoComplete="name"
                maxLength={64}
                error={errors.name}
                disabled={busy}
              />
            )}
            <Field
              label="Email address"
              id="email"
              name="email"
              type="email"
              icon={Mail}
              placeholder="you@example.com"
              required
              autoComplete="email"
              maxLength={254}
              error={errors.email}
              disabled={busy}
            />
            <PasswordField
              key={resetCount}
              label="Password"
              id="password"
              name="password"
              labelAction={
                !register &&
                !preview && (
                  <button
                    className="text-button forgot"
                    type="button"
                    disabled={busy}
                    onClick={(event) => setRecoveryEmail(event.currentTarget.form.elements.email.value)}
                  >
                    Forgot password?
                  </button>
                )
              }
              placeholder={register ? 'At least 8 characters' : 'Enter your password'}
              autoComplete={register ? 'new-password' : 'current-password'}
              error={errors.password}
              disabled={busy}
            />
            {errors.form && (
              <div className="error" role="alert">
                {errors.form}
              </div>
            )}
            <button type="submit" className="primary" disabled={busy}>
              {busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'} <ArrowRight size={18} />
            </button>
          </form>
          <div className="auth-switch">
            {preview ? (
              <a className="link" href={`${personalApp}#register`}>
                Create an account in the personal tracker
              </a>
            ) : (
              <>
                {register ? 'Already have an account?' : 'New to Folio?'}{' '}
                <button type="button" className="text-button" disabled={busy} onClick={switchMode}>
                  {register ? 'Log in' : 'Create an account'}
                </button>
              </>
            )}
          </div>
        </div>
      </section>
      {recoveryEmail !== null && (
        <Suspense fallback={<Feedback>Loading recovery…</Feedback>}>
          <PasswordDialog
            reset
            email={recoveryEmail}
            onClose={() => setRecoveryEmail(null)}
            onSuccess={(message) => {
              setRecoveryEmail(null);
              setErrors({});
              setSuccess(message);
              setResetCount((count) => count + 1);
            }}
          />
        </Suspense>
      )}
    </main>
  );
}
