import { useEffect, useState, lazy, Suspense } from 'react';
import {
  LayoutGrid,
  ArrowRightLeft,
  LogOut,
  KeyRound,
  Plus,
  CheckCircle2,
  X,
  CalendarDays,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { request, errorMessage } from '../api';
import { personalApp } from '../config';
import { Brand, Feedback } from './Shared';
import ThemeToggle from './ThemeToggle';
import TransactionList from './TransactionList';
import { moveDate, shortDate, weekStart } from '../finance';

const WeeklyReport = lazy(() => import('./WeeklyReport'));
const Editor = lazy(() => import('./TransactionForm'));
const PasswordDialog = lazy(() => import('./PasswordDialog'));
const historyOpen = () => window.location.hash === '#transactions';

function WeekPicker({ week, setWeek }) {
  const end = moveDate(week, 6);
  const today = weekStart();
  const year = end.slice(0, 4);
  return (
    <div className="week-nav">
      {week !== today && (
        <button type="button" className="text-button" onClick={() => setWeek(today)}>
          This week
        </button>
      )}
      <div className="date-control">
        <button
          type="button"
          className="icon-button"
          aria-label="Previous week"
          onClick={() => setWeek(moveDate(week, -7))}
        >
          <ChevronLeft size={17} />
        </button>
        <span aria-live="polite">
          <CalendarDays size={16} />
          {shortDate(`${week}T12:00`)}
          {week.slice(0, 4) === year ? '' : `, ${week.slice(0, 4)}`} – {shortDate(`${end}T12:00`)},{' '}
          {year}
        </span>
        <button
          type="button"
          className="icon-button"
          aria-label="Next week"
          onClick={() => setWeek(moveDate(week, 7))}
        >
          <ChevronRight size={17} />
        </button>
      </div>
    </div>
  );
}

export default function Dashboard({ user, setUser, onSignOut }) {
  const [history, setHistory] = useState(historyOpen);
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [week, setWeek] = useState(weekStart);
  const [preset, setPreset] = useState({});

  useEffect(() => {
    const changePage = () => {
      setHistory(historyOpen());
      if (!historyOpen()) setPreset({});
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', changePage);
    return () => window.removeEventListener('hashchange', changePage);
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 3500);
    return () => clearTimeout(timer);
  }, [message]);

  function showHistory(filters) {
    setPreset(filters);
    window.location.hash = 'transactions';
  }

  function saved(text, account) {
    if (account) setUser(account);
    else setRevision((version) => version + 1);
    setEditor(null);
    setMessage(text);
  }

  async function logout() {
    setSigningOut(true);
    try {
      await request('/auth/logout', { method: 'POST' });
      onSignOut();
    } catch (failure) {
      setError(`Unable to sign out. ${errorMessage(failure)}`);
      setSigningOut(false);
    }
  }

  return (
    <>
      <header className="topbar">
        <div className="wrap nav">
          <a href="#overview" aria-label="Folio home">
            <Brand />
          </a>
          <nav aria-label="Main">
            <a href="#overview" aria-current={!history ? 'page' : undefined}>
              <LayoutGrid /> Overview
            </a>
            <a href="#transactions" aria-current={history ? 'page' : undefined}>
              <ArrowRightLeft /> Transactions
            </a>
          </nav>
          <div className="account">
            <ThemeToggle />
            <span className="avatar" aria-hidden="true">
              {user.name
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part[0])
                .join('')
                .toUpperCase()}
            </span>
            <div className="account-details">
              <span className="account-name">{user.name}</span>
              {import.meta.env.VITE_LOCAL_DEMO !== 'true' && (
                <button
                  type="button"
                  className="text-button change-password"
                  title="Change password"
                  aria-label="Change password"
                  onClick={() => setChangingPassword(true)}
                  disabled={signingOut}
                >
                  <KeyRound size={15} />
                  <span>Change password</span>
                </button>
              )}
            </div>
            <button
              type="button"
              title="Sign out"
              aria-label="Sign out"
              className="icon-button"
              disabled={signingOut}
              onClick={logout}
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap workspace">
        {import.meta.env.VITE_LOCAL_DEMO === 'true' && (
          <div className="demo-note">
            Temporary preview. Entries disappear when this server stops.
            <a className="link" href={personalApp}>
              Open personal tracker
            </a>
          </div>
        )}
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        <div className="title-row">
          <h1>{history ? 'Transactions' : 'Overview'}</h1>
          {!history && <WeekPicker week={week} setWeek={setWeek} />}
          <button type="button" className="primary" onClick={() => setEditor({ mode: 'create' })}>
            <Plus size={18} />
            Add transaction
          </button>
        </div>
        {!history && (
          <Suspense fallback={<Feedback>Loading overview…</Feedback>}>
            <WeeklyReport
              revision={revision}
              budget={user.weeklyBudget}
              week={week}
              editBudget={() => setEditor({ mode: 'budget' })}
              showHistory={showHistory}
            />
          </Suspense>
        )}
        <TransactionList
          key={history ? 'full' : 'recent'}
          recent={!history}
          revision={revision}
          onAction={setEditor}
          preset={preset}
        />
      </main>
      {changingPassword && (
        <Suspense fallback={<Feedback>Loading account…</Feedback>}>
          <PasswordDialog
            email={user.email}
            onClose={() => setChangingPassword(false)}
            onSuccess={onSignOut}
          />
        </Suspense>
      )}
      {editor && (
        <Suspense fallback={<Feedback>Loading form…</Feedback>}>
          <Editor
            {...editor}
            budget={user.weeklyBudget}
            onClose={() => setEditor(null)}
            onSaved={saved}
          />
        </Suspense>
      )}
      {message && (
        <div role="status" className="toast">
          <CheckCircle2 size={19} />
          {message}
          <button
            type="button"
            onClick={() => setMessage('')}
            aria-label="Dismiss"
            className="icon-button"
          >
            <X size={16} />
          </button>
        </div>
      )}
    </>
  );
}
