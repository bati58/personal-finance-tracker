import { useEffect, useState, lazy, Suspense } from 'react';
import { LayoutGrid, ArrowRightLeft, LogOut, Plus, CheckCircle2, X } from 'lucide-react';
import { request, errorMessage } from '../api';
import { personalApp } from '../config';
import { Brand, Feedback } from './Shared';
import TransactionList from './TransactionList';
import { weekStart } from '../finance';

const WeeklyReport = lazy(() => import('./WeeklyReport'));
const Editor = lazy(() => import('./TransactionForm'));
const historyOpen = () => window.location.hash === '#transactions';

export default function Dashboard({ user, setUser, onSignOut }) {
  const [history, setHistory] = useState(historyOpen);
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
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
            <span className="avatar">{user.name[0].toUpperCase()}</span>
            <span className="account-name">{user.name}</span>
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
              setWeek={setWeek}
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
