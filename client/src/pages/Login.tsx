import { ArrowRight, LockKeyhole } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Brand } from '../components/common';
import { authApi, errorMessage } from '../services/api';

export function Login({
  onLogin,
  expired,
}: {
  onLogin: () => void;
  expired: boolean;
}) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await authApi.login(password);
      onLogin();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-shell">
      <div className="login-card">
        <Brand />
        <h1>Admin sign-in</h1>
        <p className="muted">
          Sign in to manage applications and explore logs.
        </p>
        {expired && (
          <p className="notice" role="status">
            Your session expired. Sign in to continue.
          </p>
        )}
        <form onSubmit={(event) => void submit(event)}>
          <label htmlFor="password">Password</label>
          <div className="input-icon">
            <LockKeyhole size={17} />
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              maxLength={256}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          {error && (
            <p className="inline-error" role="alert">
              {error}
            </p>
          )}
          <button className="button primary" disabled={busy} type="submit">
            {busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={17} />
          </button>
        </form>
      </div>
    </main>
  );
}
