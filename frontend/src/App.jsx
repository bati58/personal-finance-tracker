import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import AuthForm from './components/AuthForm';
import { Feedback } from './components/Shared';
import { errorMessage, request, SESSION_HINT } from './api';

const Dashboard = lazy(() => import('./components/Dashboard'));

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(() => !!localStorage.getItem(SESSION_HINT));
  const [failure, setFailure] = useState('');
  const [notice, setNotice] = useState('');

  const signedOut = useCallback((message = '') => {
    localStorage.removeItem(SESSION_HINT);
    setUser(null);
    setChecking(false);
    setNotice(message);
    window.location.hash = '';
  }, []);

  useEffect(() => {
    localStorage.removeItem('auth_token');
    const expired = () => signedOut('Your session expired. Please sign in again.');
    const sync = (event) => {
      if (event.key === SESSION_HINT) window.location.reload();
    };
    window.addEventListener('folio:expired', expired);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('folio:expired', expired);
      window.removeEventListener('storage', sync);
    };
  }, [signedOut]);

  useEffect(() => {
    if (!checking) return;
    const controller = new AbortController();
    request('/auth/me', { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setUser(data.user);
        setChecking(false);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setFailure(errorMessage(error));
      });
    return () => controller.abort();
  }, [checking]);

  function signIn(account) {
    if (window.location.hash === '#register')
      window.history.replaceState(null, '', window.location.pathname);
    localStorage.setItem(SESSION_HINT, String(Date.now()));
    setNotice('');
    setUser(account);
  }

  if (checking)
    return (
      <main className="center">
        <Feedback error={failure} retry={() => window.location.reload()}>
          Opening Folio…
        </Feedback>
      </main>
    );

  if (!user) return <AuthForm notice={notice} onAuthSuccess={signIn} />;

  return (
    <Suspense fallback={<Feedback>Opening overview…</Feedback>}>
      <Dashboard user={user} setUser={setUser} onSignOut={signedOut} />
    </Suspense>
  );
}
