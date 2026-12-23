import {
  ArrowRightLeft,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Plus,
  X
} from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { errorMessage, request } from '../api';
import { personalApp } from '../config';
import { historyView, moveDate, shortDate, weekStart } from '../finance';
import AccountMenu from './AccountMenu';
import { Brand, Feedback } from './Shared';
import ThemeToggle from './ThemeToggle';
import TransactionList from './TransactionList';

const WeeklyReport = lazy(() => import('./WeeklyReport'));
const Editor = lazy(() => import('./TransactionForm'));
const PasswordDialog = lazy(() => import('./PasswordDialog'));
const AccountDialog = lazy(() => import('./AccountDialog'));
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
  const [accountView, setAccountView] = useState(null);
  const [week, setWeek] = useState(weekStart);
  const [view, setView] = useState(historyView);

  useEffect(() => {
    const changePage = () => {
      setHistory(historyOpen());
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
    setView(historyView(filters));
    window.location.hash = 'transactions';
  }

  function saved(text, account) {
    if (account) setUser(account);
    else setRevision((version) => version + 1);
    setEditor(null);
    setAccountView(null);
    setMessage(text);
  }

  async function logout() {
    setError('');
    setSigningOut(true);
    try {
      await request('/auth/logout', { method: 'POST' });
      onSignOut();
    } catch (failure) {
      setError(`Unable to sign out. ${errorMessage(failure)}`);
      setSigningOut(false);
    }
  }

  function accountAction(action) {
    if (action === 'logout') return logout();
    if (action === 'budget') {
      setAccountView(null);
      setEditor({ mode: 'budget' });
      return;
    }
    setAccountView(action);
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
            <AccountMenu user={user} busy={signingOut} onSelect={accountAction} />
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
          <button
            type="button"
            className="primary"
            onClick={() => setEditor({ mode: 'create', week: history ? null : week })}
          >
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
          view={history ? view : undefined}
          onViewChange={setView}
          onViewAll={() => showHistory({})}
        />
      </main>
      {accountView && (
        <Suspense fallback={<Feedback>Loading account…</Feedback>}>
          {accountView === 'password' ? (
            <PasswordDialog
              email={user.email}
              onClose={() => setAccountView('settings')}
              onSuccess={onSignOut}
            />
          ) : (
            <AccountDialog
              view={accountView}
              user={user}
              onClose={() => setAccountView(null)}
              onSaved={saved}
              onAction={accountAction}
            />
          )}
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
