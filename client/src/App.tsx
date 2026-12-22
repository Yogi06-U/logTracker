import { useEffect, useState } from 'react';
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
import { Dashboard } from './pages/Dashboard';
import {
  authApi,
  errorMessage,
  isUnauthorized,
  sessionExpired,
} from './services/api';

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
        <Navigate to="/login" replace state={{ returnTo: location.pathname }} />
      );
    return (
      <Login
        expired={expired}
        onLogin={() => {
          setExpired(false);
          setSession('signed-in');
          const destination: unknown = location.state?.returnTo;
          navigate(
            destination === '/applications' || destination === '/logs'
              ? destination
              : '/',
            { replace: true },
          );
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
        <Route index element={<Dashboard />} />
        <Route path="logs" element={<Logs />} />
        <Route path="applications" element={<Applications />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
