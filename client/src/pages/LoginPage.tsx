import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Lock, LogIn, Server, UserPlus } from 'lucide-react';
import { getApiBaseUrl, setCustomApiBaseUrl } from '../lib/api';
import { User, UserRole } from '../types';

interface LoginPageProps {
  currentUser: User | null;
  onLogin: (identifier: string, password: string) => Promise<User>;
  onRegister: (payload: {
    username: string;
    email: string;
    password: string;
    displayName: string;
    role: UserRole;
  }) => Promise<User>;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  currentUser,
  onLogin,
  onRegister,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('buyer');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [showServerConfig, setShowServerConfig] = useState(false);
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());

  const resolveRedirectTarget = (user: User): string => {
    if (!fromPath || fromPath === '/login') {
      return user.role === 'seller' ? '/studio' : '/';
    }
    if (fromPath.startsWith('/admin') && user.role !== 'admin') {
      return '/';
    }
    if (fromPath.startsWith('/studio') && user.role === 'buyer') {
      return '/';
    }
    return fromPath;
  };

  useEffect(() => {
    if (currentUser) {
      navigate(resolveRedirectTarget(currentUser), { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, fromPath, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const signedInUser =
        mode === 'login'
          ? await onLogin(identifier.trim(), password)
          : await onRegister({
              username: username.trim(),
              email: email.trim(),
              password,
              displayName: displayName.trim() || username.trim(),
              role,
            });
      navigate(resolveRedirectTarget(signedInUser), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="mobile-feed-body"
      style={{
        flexShrink: 0,
        padding: 'max(20px, env(safe-area-inset-top, 0px)) 16px 36px',
        background: 'linear-gradient(180deg, #fff5f8 0%, #ffffff 48%)',
      }}
    >
      <div
        className="wn-card-light"
        style={{
          gap: 14,
          width: '100%',
          maxWidth: 420,
          margin: '8px auto 0',
          boxShadow: '0 10px 30px rgba(17,18,22,0.06)',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 6 }}>
          <img
            src="/shopon-logo.jpg"
            alt="SHOPON"
            style={{ width: 56, height: 56, borderRadius: 16, boxShadow: '0 8px 20px rgba(245,0,104,0.22)' }}
          />
          <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 900, letterSpacing: '-0.02em' }}>
            {mode === 'login' ? 'Sign In to SHOPON' : 'Create Your SHOPON Account'}
          </h2>
          <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--muted-light)' }}>
            {mode === 'login'
              ? 'Access live video shopping, auctions, orders, and seller tools.'
              : 'Choose a Buyer or Seller account to get started.'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className={`wn-btn ${mode === 'login' ? 'wn-btn-brand' : ''}`}
            style={{ flex: 1 }}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            <LogIn size={14} />
            Sign In
          </button>
          <button
            type="button"
            className={`wn-btn ${mode === 'register' ? 'wn-btn-brand' : ''}`}
            style={{ flex: 1 }}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
          >
            <UserPlus size={14} />
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {mode === 'login' ? (
            <>
              <div className="wn-field">
                <label htmlFor="login-identifier">Email or Username</label>
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Enter your email or username"
                  required
                />
              </div>
              <div className="wn-field">
                <label htmlFor="login-password">Password</label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                />
              </div>
            </>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div className="wn-field">
                  <label htmlFor="reg-username">Username</label>
                  <input
                    id="reg-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. alex_drops"
                    minLength={3}
                    required
                  />
                </div>
                <div className="wn-field">
                  <label htmlFor="reg-role">Account Type</label>
                  <select
                    id="reg-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                  >
                    <option value="buyer">Buyer</option>
                    <option value="seller">Seller</option>
                  </select>
                </div>
              </div>
              <div className="wn-field">
                <label htmlFor="reg-email">Email</label>
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div className="wn-field">
                  <label htmlFor="reg-display">Display Name</label>
                  <input
                    id="reg-display"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your Name"
                  />
                </div>
                <div className="wn-field">
                  <label htmlFor="reg-password">Password (min 6)</label>
                  <input
                    id="reg-password"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 chars"
                    minLength={6}
                    required
                  />
                </div>
              </div>
            </>
          )}

          {error && (
            <div
              role="alert"
              style={{
                background: '#fff1f2',
                border: '1px solid #fecdd3',
                color: '#be123c',
                fontSize: '0.78rem',
                fontWeight: 700,
                borderRadius: 10,
                padding: '8px 10px',
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            className="wn-btn wn-btn-brand"
            disabled={submitting}
            style={{ padding: '11px 14px', fontSize: '0.88rem' }}
          >
            <Lock size={14} />
            {submitting ? 'Signing in...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button
            type="button"
            className="wn-btn"
            style={{ fontSize: '0.74rem', padding: '6px 10px', justifyContent: 'space-between' }}
            onClick={() => setShowServerConfig((s) => !s)}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Server size={13} /> Backend Server Connection
            </span>
            <span style={{ color: 'var(--muted-light)' }}>{showServerConfig ? 'Hide' : 'Configure'}</span>
          </button>
          {showServerConfig && (
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                placeholder="https://whatnot-live-backend.onrender.com"
                style={{
                  flex: 1,
                  background: 'var(--surface-light)',
                  border: '1px solid var(--border-light)',
                  borderRadius: 10,
                  padding: '7px 10px',
                  fontSize: '0.76rem',
                }}
              />
              <button
                type="button"
                className="wn-btn wn-btn-dark"
                onClick={() => {
                  setCustomApiBaseUrl(apiUrl);
                  window.location.reload();
                }}
              >
                Apply
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
