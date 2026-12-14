import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Flame,
  Lock,
  Mail,
  Server,
  ShieldCheck,
  Sparkles,
  Store,
  X,
  Zap,
} from 'lucide-react';
import { api, getApiBaseUrl, setCustomApiBaseUrl } from '../lib/api';
import { useBackOverlay } from '../lib/backNav';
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
  const [step, setStep] = useState<'options' | 'email' | 'forgot'>('options');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('buyer');
  const [error, setError] = useState<string | null>(null);
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  const [resetCode, setResetCode] = useState('');
  const [resetNewPw, setResetNewPw] = useState('');
  const [resetRequested, setResetRequested] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [showServerConfig, setShowServerConfig] = useState(false);
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());
  const [legalSheet, setLegalSheet] = useState<'terms' | 'privacy' | null>(null);

  useBackOverlay(Boolean(legalSheet), () => setLegalSheet(null));

  const resolveRedirectTarget = (user?: User | null): string => {
    if (!user?.role) return '/';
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
      setError(
        err instanceof Error
          ? err.message
          : 'Authentication failed. Please check your credentials.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const switchAuthMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setError(null);
    if (nextMode === 'login') {
      setRole('buyer');
    }
  };

  return (
    <div className="mobile-feed-body shopon-auth-screen">
      <div className="shopon-auth-container">
        <div className="shopon-auth-badges">
          <span className="shopon-auth-chip yellow">
            <Zap size={12} /> Live Auctions
          </span>
          <span className="shopon-auth-chip pink">
            <Flame size={12} /> Instant Drops
          </span>
          <span className="shopon-auth-chip teal">
            <ShieldCheck size={12} /> Buyer Protection
          </span>
        </div>

        <div className="shopon-auth-hero">
          <div className="shopon-auth-logo-wrap">
            <img src="/shopon-logo.jpg" alt="SHOPON" />
          </div>
          <h2 className="shopon-auth-title">
            {mode === 'login' ? 'Log in to SHOPON' : 'Sign up for SHOPON'}
          </h2>
          <p className="shopon-auth-subtitle">
            {mode === 'login'
              ? 'Watch live sellers, place real-time bids, and score deals.'
              : 'Create your live buyer or seller account in seconds.'}
          </p>
        </div>

        {step === 'options' ? (
          <div className="shopon-pill-stack">
            <button
              type="button"
              className="shopon-pill-btn dark"
              onClick={() => {
                setError(null);
                setStep('email');
              }}
            >
              <Mail size={18} />
              Continue with Email
            </button>

            <button
              type="button"
              className="shopon-pill-btn brand"
              onClick={() => {
                setMode('register');
                setRole('seller');
                setError(null);
                setStep('email');
              }}
            >
              <Store size={18} />
              Continue as Seller
            </button>

            <button
              type="button"
              className="shopon-pill-btn yellow"
              onClick={() => navigate('/')}
            >
              <Sparkles size={18} />
              Explore Live Drops
            </button>
          </div>
        ) : step === 'forgot' ? (
          <div className="shopon-auth-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <button
                type="button"
                onClick={() => {
                  setStep('email');
                  setError(null);
                  setResetMsg(null);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: '4px 0',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontWeight: 800,
                  fontSize: '0.8rem',
                  color: '#374151',
                  cursor: 'pointer',
                }}
              >
                <ArrowLeft size={15} />
                Back to Sign In
              </button>
              <span className="shopon-auth-chip pink">Password Recovery</span>
            </div>

            {!resetRequested ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setError(null);
                  setSubmitting(true);
                  try {
                    const res = await api.forgotPassword(identifier.trim());
                    setResetMsg(
                      res.sandboxResetCode
                        ? `${res.message} Sandbox code: ${res.sandboxResetCode}`
                        : res.message,
                    );
                    setResetRequested(true);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Unable to request code');
                  } finally {
                    setSubmitting(false);
                  }
                }}
                style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                <div className="wn-field">
                  <label htmlFor="forgot-identifier">Email or Username</label>
                  <input
                    id="forgot-identifier"
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Enter your account email or username"
                    required
                  />
                </div>
                {error && <div role="alert" style={{ color: '#be123c', fontSize: '0.78rem', fontWeight: 700 }}>{error}</div>}
                <button type="submit" className="shopon-pill-btn dark" disabled={submitting}>
                  {submitting ? 'Sending...' : 'Request Reset Code'}
                </button>
              </form>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setError(null);
                  setSubmitting(true);
                  try {
                    const res = await api.resetPassword(identifier.trim(), resetCode.trim(), resetNewPw);
                    setError(null);
                    setResetMsg(res.message);
                    setResetRequested(false);
                    setResetCode('');
                    setResetNewPw('');
                    setStep('email');
                    setMode('login');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Password reset failed');
                  } finally {
                    setSubmitting(false);
                  }
                }}
                style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                {resetMsg && (
                  <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#047857', fontSize: '0.76rem', fontWeight: 700, borderRadius: 10, padding: '8px 10px' }}>
                    {resetMsg}
                  </div>
                )}
                <div className="wn-field">
                  <label htmlFor="reset-code">6-Digit Code</label>
                  <input
                    id="reset-code"
                    type="text"
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    placeholder="Enter 6-digit code"
                    required
                  />
                </div>
                <div className="wn-field">
                  <label htmlFor="reset-new-pw">New Password (min 6)</label>
                  <input
                    id="reset-new-pw"
                    type="password"
                    value={resetNewPw}
                    onChange={(e) => setResetNewPw(e.target.value)}
                    placeholder="New password"
                    minLength={6}
                    required
                  />
                </div>
                {error && <div role="alert" style={{ color: '#be123c', fontSize: '0.78rem', fontWeight: 700 }}>{error}</div>}
                <button type="submit" className="shopon-pill-btn brand" disabled={submitting}>
                  {submitting ? 'Resetting...' : 'Set New Password'}
                </button>
              </form>
            )}
          </div>
        ) : (
          <div className="shopon-auth-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <button
                type="button"
                onClick={() => {
                  setStep('options');
                  setError(null);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: '4px 0',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontWeight: 800,
                  fontSize: '0.8rem',
                  color: '#374151',
                  cursor: 'pointer',
                }}
              >
                <ArrowLeft size={15} />
                All options
              </button>
              <span
                className={`shopon-auth-chip ${mode === 'register' && role === 'seller' ? 'pink' : 'yellow'}`}
              >
                {mode === 'login'
                  ? 'Email Login'
                  : role === 'seller'
                  ? 'Seller Sign Up'
                  : 'Buyer Sign Up'}
              </span>
            </div>

            {resetMsg && mode === 'login' && (
              <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#047857', fontSize: '0.76rem', fontWeight: 700, borderRadius: 10, padding: '8px 10px' }}>
                {resetMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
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
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setResetMsg(null);
                        setResetRequested(false);
                        setStep('forgot');
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        color: 'var(--brand-accent)',
                        cursor: 'pointer',
                      }}
                    >
                      Forgot password?
                    </button>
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
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div>{error}</div>
                  {getApiBaseUrl() && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap', fontSize: '0.72rem' }}>
                      <span>Server: <code>{getApiBaseUrl()}</code></span>
                      <button
                        type="button"
                        className="wn-btn"
                        style={{ padding: '4px 8px', fontSize: '0.7rem' }}
                        onClick={() => {
                          setCustomApiBaseUrl('');
                          window.location.reload();
                        }}
                      >
                        Reset to Default Server
                      </button>
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                className="shopon-pill-btn brand"
                disabled={submitting}
              >
                <Lock size={15} />
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                  ? 'Sign In'
                  : 'Create Account'}
              </button>
            </form>
          </div>
        )}

        <div className="shopon-auth-footer">
          <div style={{ fontSize: '0.86rem', color: '#4b5563', fontWeight: 500 }}>
            {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}
          </div>

          <button
            type="button"
            className="shopon-pill-btn soft"
            onClick={() => switchAuthMode(mode === 'login' ? 'register' : 'login')}
          >
            {mode === 'login' ? 'Sign Up' : 'Log In'}
          </button>

          <p className="shopon-auth-legal">
            By continuing, you agree to our{' '}
            <button
              type="button"
              className="shopon-legal-link"
              onClick={() => setLegalSheet('terms')}
            >
              Terms of Service
            </button>{' '}
            and{' '}
            <button
              type="button"
              className="shopon-legal-link"
              onClick={() => setLegalSheet('privacy')}
            >
              Privacy Policy
            </button>
          </p>

          <div style={{ width: '100%', paddingTop: 4 }}>
            <button
              type="button"
              className="wn-btn"
              style={{
                width: '100%',
                fontSize: '0.72rem',
                padding: '6px 12px',
                justifyContent: 'space-between',
                background: 'rgba(255,255,255,0.8)',
              }}
              onClick={() => setShowServerConfig((s) => !s)}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Server size={13} /> Backend Server Connection
              </span>
              <span style={{ color: 'var(--muted-light)' }}>
                {showServerConfig ? 'Hide' : 'Configure'}
              </span>
            </button>
            {showServerConfig && (
              <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                <input
                  value={apiUrl}
                  onChange={(e) => setApiUrl(e.target.value)}
                  placeholder="https://whatnot-live-backend.onrender.com"
                  style={{
                    flex: 1,
                    background: '#ffffff',
                    border: '1px solid var(--border-light)',
                    borderRadius: 10,
                    padding: '7px 10px',
                    fontSize: '16px',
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
                <button
                  type="button"
                  className="wn-btn"
                  onClick={() => {
                    setCustomApiBaseUrl('');
                    window.location.reload();
                  }}
                >
                  Reset
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {legalSheet && (
        <div
          className="sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={legalSheet === 'terms' ? 'Terms of Service' : 'Privacy Policy'}
          onClick={() => setLegalSheet(null)}
        >
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900 }}>
                {legalSheet === 'terms' ? 'SHOPON Terms of Service' : 'SHOPON Privacy Policy'}
              </h3>
              <button
                type="button"
                className="wn-btn"
                style={{ padding: '6px 8px' }}
                aria-label="Close"
                onClick={() => setLegalSheet(null)}
              >
                <X size={15} />
              </button>
            </div>
            <div style={{ fontSize: '0.84rem', lineHeight: 1.5, color: '#374151', marginTop: 8 }}>
              {legalSheet === 'terms' ? (
                <p style={{ margin: 0 }}>
                  All live auction bids placed on SHOPON are binding commitments to purchase when you
                  are the highest bidder at auction close. Sellers must accurately represent item
                  condition and ship confirmed orders promptly with valid tracking.
                </p>
              ) : (
                <p style={{ margin: 0 }}>
                  SHOPON stores only the account details, session tokens, live chat messages, and
                  order history needed to run live video streams, real-time auctions, and fulfillment.
                  Tokens stay on your device until you sign out.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
