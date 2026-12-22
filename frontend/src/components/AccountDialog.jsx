import { useState } from 'react';
import Dialog from '@mui/material/Dialog';
import { CalendarDays, ChevronRight, KeyRound, Mail, UserRound, Wallet, X } from 'lucide-react';
import { Avatar, Field } from './Shared';
import { ThemePicker } from './ThemeToggle';
import { money } from '../finance';
import { errorMessage, request } from '../api';

function Settings({ user, onAction }) {
  return (
    <>
      <section className="appearance">
        <h3>Appearance</h3>
        <ThemePicker />
      </section>
      <div className="settings-list">
        <button type="button" onClick={() => onAction('budget')}>
          <Wallet size={19} />
          <span>
            Weekly budget
            <small>{user.weeklyBudget ? money(user.weeklyBudget) : 'Set a spending target'}</small>
          </span>
          <ChevronRight size={17} />
        </button>
        {import.meta.env.VITE_LOCAL_DEMO !== 'true' && (
          <button type="button" onClick={() => onAction('password')}>
            <KeyRound size={19} />
            <span>Change password</span>
            <ChevronRight size={17} />
          </button>
        )}
      </div>
    </>
  );
}

export default function AccountDialog({ view, user, onClose, onSaved, onAction }) {
  const [name, setName] = useState(user.name);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const profile = view === 'profile';

  async function save(event) {
    event.preventDefault();
    if (busy || name.trim() === user.name) return;
    if (name.trim().length < 2) {
      setErrors({ name: 'Enter at least two characters.' });
      return;
    }
    setBusy(true);
    try {
      const { data } = await request('/auth/profile', { method: 'PATCH', data: { name: name.trim() } });
      onSaved('Profile updated.', data.user);
    } catch (error) {
      setErrors(error.fields?.name ? { name: error.fields.name[0] } : { form: errorMessage(error) });
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onClose={busy ? undefined : onClose}
      aria-labelledby="account-title"
      fullWidth
      maxWidth="xs"
      slotProps={{ paper: { className: 'dialog-paper' } }}
    >
      <div className="editor account-panel">
        <div className="row">
          <h2 id="account-title">{profile ? 'Profile' : 'Settings'}</h2>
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
        {profile ? (
          <form className="profile-form" onSubmit={save}>
            <div className="profile-card">
              <Avatar name={user.name} />
              <div>
                <strong>{user.name}</strong>
                <small>
                  <CalendarDays size={14} />
                  Member since{' '}
                  {new Date(user.createdAt).toLocaleDateString('en-US', {
                    month: 'long',
                    year: 'numeric'
                  })}
                </small>
              </div>
            </div>
            <Field
              label="Full name"
              id="profile-name"
              name="name"
              icon={UserRound}
              autoComplete="name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setErrors({});
              }}
              required
              maxLength={64}
              disabled={busy}
              error={errors.name}
            />
            <Field
              label="Email address"
              id="profile-email"
              icon={Mail}
              readOnly
              type="email"
              value={user.email}
            />
            {errors.form && (
              <div role="alert" className="error">
                {errors.form}
              </div>
            )}
            <div className="actions">
              <button className="secondary" type="button" onClick={onClose} disabled={busy}>
                Cancel
              </button>
              <button className="primary" type="submit" disabled={busy || name.trim() === user.name}>
                {busy ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        ) : (
          <Settings user={user} onAction={onAction} />
        )}
      </div>
    </Dialog>
  );
}
