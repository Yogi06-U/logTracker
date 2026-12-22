import { lazy, Suspense, useEffect, useState } from 'react';
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { Feedback } from './components/common';
import { Layout } from './components/Layout';
import { Login } from './pages/Login';
import { Applications } from './pages/Applications';
import { Logs } from './pages/Logs';
import {
  authApi,
  errorMessage,
  isUnauthorized,
  sessionExpired,
} from './services/api';

const Dashboard = lazy(() =>
  import('./pages/Dashboard').then(({ Dashboard }) => ({ default: Dashboard })),
);

export function App() {
  const [session, setSession] = useState<
    'checking' | 'signed-in' | 'signed-out' | 'unavailable'
  >('checking');
  const [attempt, setAttempt] = useState(0);
  const [expired, setExpired] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [logoutError, setLogoutError] = useState<string>();
  const location = useLocation();
  const navigate = useNavigate();
  const destination: unknown = location.state?.returnTo;
  const returnTo =
    typeof destination === 'string' &&
    /^\/(?:applications|logs)(?:\?|$)/.test(destination)
      ? destination
      : '/';

  useEffect(() => {
    const controller = new AbortController();
    void authApi.session(controller.signal).then(
      () => {
        if (!controller.signal.aborted) setSession('signed-in');
      },
      (error: unknown) => {
        if (!controller.signal.aborted)
          setSession(isUnauthorized(error) ? 'signed-out' : 'unavailable');
      },
    );
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    function expire() {
      setExpired(true);
      setSession('signed-out');
    }
    window.addEventListener(sessionExpired, expire);
    return () => window.removeEventListener(sessionExpired, expire);
  }, []);

  async function logout() {
    setLogoutBusy(true);
    setLogoutError(undefined);
    try {
      await authApi.logout();
      setExpired(false);
      setSession('signed-out');
      navigate('/login', { replace: true });
    } catch (error) {
      setLogoutError(errorMessage(error));
    } finally {
      setLogoutBusy(false);
    }
  }

  if (session === 'checking')
    return (
      <main className="login-shell">
        <Feedback loading />
      </main>
    );
  if (session === 'unavailable')
    return (
      <main className="login-shell">
        <Feedback
          error="Could not verify your session."
          retry={() => {
            setSession('checking');
            setAttempt((count) => count + 1);
          }}
        />
      </main>
    );
  if (session === 'signed-out') {
    if (location.pathname !== '/login')
      return (
        <Navigate
          to="/login"
          replace
          state={{ returnTo: location.pathname + location.search }}
        />
      );
    return (
      <Login
        expired={expired}
        onLogin={() => {
          setExpired(false);
          setSession('signed-in');
        }}
      />
    );
  }
  return (
    <Routes>
      <Route
        element={
          <Layout
            logout={() => void logout()}
            busy={logoutBusy}
            error={logoutError}
          />
        }
      >
        <Route
          index
          element={
            <Suspense fallback={<Feedback loading />}>
              <Dashboard />
            </Suspense>
          }
        />
        <Route path="logs" element={<Logs />} />
        <Route path="applications" element={<Applications />} />
      </Route>
      <Route path="/login" element={<Navigate to={returnTo} replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
