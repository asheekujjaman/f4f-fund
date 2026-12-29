import { useState, type FormEvent } from 'react';
import { AlertTriangle, Eye, EyeOff, KeyRound, Lock, LogIn, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { ThemeSwitcher } from '../components/ThemeSwitcher';
import { useApp } from '../context/AppContext';
import { isConfigured } from '../firebase-config';
import { claimSuperAdmin } from '../lib/db';

export function LoginPage() {
  const { user, userEmail, needsInit, denied, login, logout } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  if (!isConfigured) {
    return (
      <div className="center-screen">
        <div className="card login-card stack" style={{ maxWidth: 500 }}>
          <div className="row between">
            <span className="badge primary">Setup Required</span>
            <ThemeSwitcher compact />
          </div>
          <div className="brand-logo">F4F</div>
          <h2 style={{ textAlign: 'center' }}>Connect Firebase Project</h2>
          <p className="muted small" style={{ margin: 0 }}>
            Open <code>src/firebase-config.ts</code> and paste your free Firebase Web App config values, then deploy or reload.
            Follow <code>SETUP_GUIDE.md</code> for step-by-step instructions.
          </p>
        </div>
      </div>
    );
  }

  if (user && needsInit) {
    const handleClaim = async () => {
      if (!user.email) return;
      setBusy(true);
      setErr('');
      try {
        await claimSuperAdmin(user.uid, user.email);
      } catch (ex: unknown) {
        setErr(ex instanceof Error ? ex.message : 'Failed to initialize Super Admin.');
        setBusy(false);
      }
    };
    return (
      <div className="center-screen">
        <div className="card login-card stack" style={{ maxWidth: 440 }}>
          <div className="row between">
            <span className="badge primary">First-Time Setup</span>
            <ThemeSwitcher compact />
          </div>
          <div className="brand-logo">
            <ShieldCheck size={30} />
          </div>
          <h2 style={{ textAlign: 'center' }}>Activate Super Admin</h2>
          <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
            Signed in as <b>{userEmail}</b>. Since this database is brand new, click below once to lock your account as the permanent{' '}
            <b>Super Admin</b>.
          </p>
          {err && (
            <div className="alert error">
              <AlertTriangle size={18} />
              <div>{err}</div>
            </div>
          )}
          <button type="button" className="btn primary" onClick={handleClaim} disabled={busy}>
            <ShieldCheck size={18} /> {busy ? 'Activating…' : 'Activate Super Admin'}
          </button>
          <button type="button" className="btn ghost" onClick={logout} disabled={busy}>
            <LogOut size={16} /> Sign in with a different account
          </button>
        </div>
      </div>
    );
  }

  if (user && denied) {
    return (
      <div className="center-screen">
        <div className="card login-card stack" style={{ maxWidth: 430 }}>
          <div className="brand-logo" style={{ background: 'var(--out)', color: '#fff' }}>
            <ShieldAlert size={30} />
          </div>
          <h2 style={{ textAlign: 'center' }}>Access Not Enabled</h2>
          <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
            Your account (<b>{userEmail}</b>) is not on the active member allowlist for this group. Please contact the Super Admin.
          </p>
          <button type="button" className="btn primary" onClick={logout}>
            <LogOut size={16} /> Sign Out
          </button>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!username.trim() || !password) {
      setErr('Enter your username and password.');
      return;
    }
    setBusy(true);
    try {
      await login(username, password);
    } catch (ex: unknown) {
      const code = (ex as { code?: string })?.code || '';
      if (
        code.includes('invalid-credential') ||
        code.includes('wrong-password') ||
        code.includes('user-not-found') ||
        code.includes('invalid-email')
      ) {
        setErr('Invalid username or password.');
      } else if (code.includes('too-many-requests')) {
        setErr('Too many failed attempts. Please wait a few minutes and try again.');
      } else {
        setErr(ex instanceof Error ? ex.message : 'Sign-in failed.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="center-screen">
      <div className="card login-card stack">
        <div className="row between">
          <span className="badge">
            <Lock size={12} /> Private Member Portal
          </span>
          <ThemeSwitcher compact />
        </div>

        <div style={{ textAlign: 'center', marginTop: 4 }}>
          <div className="brand-logo">F4F</div>
          <h2>F4F Funding Group</h2>
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            Sign in with your assigned member username & password
          </p>
        </div>

        {err && (
          <div className="alert error">
            <AlertTriangle size={18} />
            <div>{err}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="stack" style={{ gap: 14 }}>
          <label className="field">
            <span>Username or Email</span>
            <input
              type="text"
              className="input"
              autoComplete="username"
              placeholder="Enter your username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </label>

          <label className="field">
            <span>Password</span>
            <div className="pw-wrap">
              <input
                type={showPw ? 'text' : 'password'}
                className="input"
                style={{ paddingRight: 42 }}
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className="btn ghost icon-only"
                onClick={() => setShowPw((s) => !s)}
                aria-label={showPw ? 'Hide password' : 'Show password'}
              >
                {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </label>

          <button type="submit" className="btn primary" style={{ padding: '11px 16px' }} disabled={busy}>
            <LogIn size={18} /> {busy ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        <div className="row" style={{ justifyContent: 'center', gap: 6, fontSize: 12, color: 'var(--muted)' }}>
          <KeyRound size={13} />
          <span>Forgot password? Contact Super Admin to reset.</span>
        </div>
      </div>
    </div>
  );
}
