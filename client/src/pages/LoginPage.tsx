import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Mail,
  Server,
  UserPlus,
  X,
} from 'lucide-react';
import { api, getApiBaseUrl, setCustomApiBaseUrl } from '../lib/api';
import { useBackOverlay } from '../lib/backNav';
import { User, UserRole } from '../types';

const RECENT_ACCOUNTS_KEY = 'shopon_recent_accounts';

interface RecentAccount {
  email: string;
  displayName: string;
}

function loadRecentAccounts(): RecentAccount[] {
  try {
    const raw = localStorage.getItem(RECENT_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentAccount =>
        Boolean(item && typeof item.email === 'string' && item.email.includes('@')),
    );
  } catch {
    return [];
  }
}

function saveRecentAccount(user: User) {
  if (!user?.email) return;
  try {
    const existing = loadRecentAccounts().filter(
      (a) => a.email.toLowerCase() !== user.email.toLowerCase(),
    );
    const updated: RecentAccount[] = [
      { email: user.email, displayName: user.displayName || user.username },
      ...existing,
    ].slice(0, 4);
    localStorage.setItem(RECENT_ACCOUNTS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors in private mode
  }
}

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
  const [showAccountChooser, setShowAccountChooser] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [certifyAdult, setCertifyAdult] = useState(true);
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
  const [recentAccounts, setRecentAccounts] = useState<RecentAccount[]>(() => loadRecentAccounts());

  useBackOverlay(Boolean(legalSheet), () => setLegalSheet(null));
  useBackOverlay(showAccountChooser, () => setShowAccountChooser(false));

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
    if (mode === 'register' && (!agreeTerms || !certifyAdult)) {
      setError('Please agree to the Terms of Service and confirm you are at least 18 years old.');
      return;
    }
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
      saveRecentAccount(signedInUser);
      setRecentAccounts(loadRecentAccounts());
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
      <div className={`shopon-auth-container ${step !== 'options' ? 'is-form-step' : ''}`}>
        {step === 'options' ? (
          <div className="shopon-auth-hero">
            <div className="shopon-auth-logo-wrap">
              <img src="/shopon-icon-192.png" alt="SHOPON" />
            </div>
            <h1 className="shopon-auth-title">
              {mode === 'login' ? 'Log in to SHOPON' : 'Sign up for SHOPON'}
            </h1>
          </div>
        ) : (
          <div className="shopon-auth-form-topbar">
            <button
              type="button"
              className="shopon-auth-close-btn"
              aria-label="Close"
              onClick={() => {
                setStep('options');
                setError(null);
                setResetMsg(null);
              }}
            >
              <X size={24} strokeWidth={2.2} />
            </button>
            <div className="shopon-auth-mini-logo">
              <img src="/shopon-icon-192.png" alt="SHOPON" />
            </div>
            <span className="shopon-auth-topbar-spacer" aria-hidden="true" />
          </div>
        )}

        {step === 'options' ? (
          <div className="shopon-pill-stack">
            <button
              type="button"
              className="shopon-pill-btn yellow"
              onClick={() => {
                setError(null);
                setShowAccountChooser(true);
              }}
            >
              <span className="shopon-pill-google-badge" aria-hidden="true">
                <svg width="15" height="15" viewBox="0 0 24 24">
                  <path
                    fill="#EA4335"
                    d="M12 5.04c1.64 0 3.12.57 4.28 1.67l3.19-3.19C17.54 1.72 15.02.67 12 .67 7.36.67 3.37 3.33 1.44 7.21l3.73 2.89C6.06 7.45 8.78 5.04 12 5.04z"
                  />
                  <path
                    fill="#4285F4"
                    d="M23.04 12.27c0-.79-.07-1.56-.21-2.3H12v4.36h6.19c-.27 1.43-1.08 2.65-2.3 3.46l3.7 2.87c2.16-1.99 3.45-4.93 3.45-8.39z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.17 14.3a7.01 7.01 0 0 1 0-4.6L1.44 6.81a11.35 11.35 0 0 0 0 10.38l3.73-2.89z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23.33c3.06 0 5.63-1.01 7.51-2.74l-3.7-2.87c-1.02.69-2.33 1.1-3.81 1.1-3.22 0-5.94-2.41-6.83-5.64l-3.73 2.89C3.37 20.67 7.36 23.33 12 23.33z"
                  />
                </svg>
              </span>
              Continue with Google
            </button>

            <button
              type="button"
              className="shopon-pill-btn brand"
              onClick={() => {
                setError(null);
                setShowAccountChooser(true);
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#ffffff"
                  d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.84 3.44 8.87 8 9.8V15H8v-3h2V9.5C10 7.57 11.57 6 13.5 6H16v3h-2c-.55 0-1 .45-1 1v2h3v3h-3v6.95c5.05-.5 9-4.76 9-9.95z"
                />
              </svg>
              Continue with Facebook
            </button>

            <button
              type="button"
              className="shopon-pill-btn coral-outline"
              onClick={() => {
                setError(null);
                setStep('email');
              }}
            >
              <Mail size={18} />
              Continue with Email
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
          <div className="shopon-auth-form-stage">
            <div className="shopon-auth-form-header">
              <h1 className="shopon-auth-heading-left">
                {mode === 'login' ? "Let's jump back in" : "Let's get you signed up"}
              </h1>
              {mode === 'register' && (
                <p className="shopon-auth-form-sub">
                  You&apos;ll use this to log in next time.
                </p>
              )}
            </div>

            {resetMsg && mode === 'login' && (
              <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#047857', fontSize: '0.78rem', fontWeight: 700, borderRadius: 12, padding: '8px 12px', marginBottom: 12 }}>
                {resetMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="shopon-auth-form">
              {mode === 'login' ? (
                <>
                  <div className="shopon-boxed-field">
                    <span className="shopon-boxed-label-row">
                      <label htmlFor="login-identifier">Email or Username</label>
                      <span className="shopon-req" aria-hidden="true">*</span>
                    </span>
                    <input
                      id="login-identifier"
                      type="text"
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="you@example.com"
                      required
                    />
                  </div>
                  <div className="shopon-boxed-field has-eye">
                    <span className="shopon-boxed-label-row">
                      <label htmlFor="login-password">Password</label>
                      <span className="shopon-req" aria-hidden="true">*</span>
                    </span>
                    <div className="shopon-boxed-input-row">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter password"
                        required
                      />
                      <button
                        type="button"
                        className="shopon-eye-btn"
                        aria-label={showPassword ? 'Hide input value' : 'Reveal input value'}
                        onClick={() => setShowPassword((v) => !v)}
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'center', marginTop: 2 }}>
                    <button
                      type="button"
                      className="shopon-forgot-link"
                      onClick={() => {
                        setError(null);
                        setResetMsg(null);
                        setResetRequested(false);
                        setStep('forgot');
                      }}
                    >
                      Forgot password?
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div className="shopon-boxed-field">
                      <span className="shopon-boxed-label-row">
                        <label htmlFor="reg-username">Username</label>
                        <span className="shopon-req" aria-hidden="true">*</span>
                      </span>
                      <input
                        id="reg-username"
                        type="text"
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="alex_drops"
                        minLength={3}
                        required
                      />
                    </div>
                    <div className="shopon-boxed-field">
                      <span className="shopon-boxed-label-row">
                        <label htmlFor="reg-role">Account Type</label>
                        <span className="shopon-req" aria-hidden="true">*</span>
                      </span>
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
                  <div className="shopon-boxed-field">
                    <span className="shopon-boxed-label-row">
                      <label htmlFor="reg-email">Email</label>
                      <span className="shopon-req" aria-hidden="true">*</span>
                    </span>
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
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div className="shopon-boxed-field">
                      <span className="shopon-boxed-label-row">
                        <label htmlFor="reg-display">Display Name</label>
                        <span className="shopon-req" aria-hidden="true">*</span>
                      </span>
                      <input
                        id="reg-display"
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Full Name"
                      />
                    </div>
                    <div className="shopon-boxed-field has-eye">
                      <span className="shopon-boxed-label-row">
                        <label htmlFor="reg-password">Password (min 6)</label>
                        <span className="shopon-req" aria-hidden="true">*</span>
                      </span>
                      <div className="shopon-boxed-input-row">
                        <input
                          id="reg-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Min 6 chars"
                          minLength={6}
                          required
                        />
                        <button
                          type="button"
                          className="shopon-eye-btn"
                          aria-label={showPassword ? 'Hide input value' : 'Reveal input value'}
                          onClick={() => setShowPassword((v) => !v)}
                        >
                          {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="shopon-consent-list">
                    <label className="shopon-consent-row">
                      <input
                        type="checkbox"
                        checked={agreeTerms}
                        onChange={(e) => setAgreeTerms(e.target.checked)}
                      />
                      <span>
                        I agree with the{' '}
                        <button
                          type="button"
                          className="shopon-legal-link"
                          onClick={(ev) => {
                            ev.preventDefault();
                            setLegalSheet('terms');
                          }}
                        >
                          Terms of Service
                        </button>{' '}
                        and confirm I have read the{' '}
                        <button
                          type="button"
                          className="shopon-legal-link"
                          onClick={(ev) => {
                            ev.preventDefault();
                            setLegalSheet('privacy');
                          }}
                        >
                          Privacy Policy
                        </button>
                      </span>
                    </label>
                    <label className="shopon-consent-row">
                      <input
                        type="checkbox"
                        checked={certifyAdult}
                        onChange={(e) => setCertifyAdult(e.target.checked)}
                      />
                      <span>I certify that I am at least 18 years old</span>
                    </label>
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
                    borderRadius: 12,
                    padding: '9px 12px',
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
                aria-label={mode === 'login' ? 'Sign In' : 'Create Account'}
                className={`shopon-pill-btn shopon-auth-submit-btn ${
                  (mode === 'login' ? identifier.trim() && password : username.trim() && email.trim() && password.length >= 6 && agreeTerms && certifyAdult)
                    ? 'brand'
                    : 'muted-cta'
                }`}
                disabled={submitting}
              >
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                  ? 'Log In'
                  : 'Sign Up'}
              </button>
            </form>
          </div>
        )}

        <div className={`shopon-auth-footer ${step !== 'options' ? 'is-compact' : ''}`}>
          {step === 'options' ? (
            <>
              <div style={{ fontSize: '0.88rem', color: '#4b5563', fontWeight: 500 }}>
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
            </>
          ) : (
            <div className="shopon-auth-inline-switch">
              <span>{mode === 'login' ? "Don't have an account?" : 'Already have an account?'}</span>
              <button
                type="button"
                className="shopon-inline-switch-btn"
                onClick={() => switchAuthMode(mode === 'login' ? 'register' : 'login')}
              >
                {mode === 'login' ? 'Sign Up' : 'Log In'}
              </button>
            </div>
          )}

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

      {showAccountChooser && (
        <div
          className="shopon-chooser-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Choose an account"
          onClick={() => setShowAccountChooser(false)}
        >
          <div className="shopon-chooser-card" onClick={(e) => e.stopPropagation()}>
            <div className="shopon-auth-mini-logo">
              <img src="/shopon-icon-192.png" alt="SHOPON" />
            </div>
            <h2 className="shopon-chooser-title">Choose an account</h2>
            <p className="shopon-chooser-subtitle">to continue to SHOPON</p>

            <div className="shopon-chooser-list">
              {recentAccounts.length === 0 ? (
                <div className="shopon-chooser-empty">
                  No previously signed-in accounts on this device yet.
                </div>
              ) : (
                recentAccounts.map((acct, idx) => (
                  <button
                    key={acct.email}
                    type="button"
                    className="shopon-chooser-row"
                    onClick={() => {
                      setShowAccountChooser(false);
                      setMode('login');
                      setIdentifier(acct.email);
                      setPassword('');
                      setError(null);
                      setStep('email');
                    }}
                  >
                    <span className={`shopon-chooser-avatar color-${idx % 3}`}>
                      {(acct.displayName || acct.email).slice(0, 1).toUpperCase()}
                    </span>
                    <span className="shopon-chooser-meta">
                      <span className="shopon-chooser-name">{acct.displayName}</span>
                      <span className="shopon-chooser-email">{acct.email}</span>
                    </span>
                  </button>
                ))
              )}

              <button
                type="button"
                className="shopon-chooser-row add-new"
                onClick={() => {
                  setShowAccountChooser(false);
                  setError(null);
                  setStep('email');
                }}
              >
                <span className="shopon-chooser-add-icon">
                  <UserPlus size={18} />
                </span>
                <span className="shopon-chooser-name">Add another account</span>
              </button>
            </div>
          </div>
        </div>
      )}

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
