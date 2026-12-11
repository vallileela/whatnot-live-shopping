import React, { useState } from 'react';
import { X } from 'lucide-react';
import { User, UserRole } from '../types';
import { formatMoney } from '../lib/api';

interface AuthModalProps {
  users: User[];
  currentUser: User | null;
  onDemoLogin: (user: User) => Promise<void>;
  onLogin: (identifier: string, password: string) => Promise<void>;
  onRegister: (payload: {
    username: string;
    email: string;
    password: string;
    displayName: string;
    role: UserRole;
  }) => Promise<void>;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  users,
  currentUser,
  onDemoLogin,
  onLogin,
  onRegister,
  onClose,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('buyer');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await onLogin(identifier, password);
      } else {
        await onRegister({
          username,
          email,
          password,
          displayName: displayName || username,
          role,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel light" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '90%' }}>
        <div className="sheet-handle" />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <img src="/shopon-logo.jpg" alt="SHOPON" className="wn-logo-img" />
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900 }}>SHOPON Account</h3>
          </div>
          <button type="button" className="wn-btn" onClick={onClose} style={{ padding: '5px 8px' }}>
            <X size={15} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className={`wn-btn ${mode === 'login' ? 'wn-btn-brand' : ''}`}
            style={{ flex: 1 }}
            onClick={() => setMode('login')}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`wn-btn ${mode === 'register' ? 'wn-btn-brand' : ''}`}
            style={{ flex: 1 }}
            onClick={() => setMode('register')}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {mode === 'login' ? (
            <>
              <div className="wn-field">
                <label>Email or Username</label>
                <input
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="buyer1@shopon.live or collector_alex"
                  required
                />
              </div>
              <div className="wn-field">
                <label>Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Demo password: shopon1234"
                  required
                />
              </div>
            </>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div className="wn-field">
                  <label>Username</label>
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. alex_drops"
                    required
                  />
                </div>
                <div className="wn-field">
                  <label>Account Type</label>
                  <select value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
                    <option value="buyer">Buyer</option>
                    <option value="seller">Seller</option>
                  </select>
                </div>
              </div>
              <div className="wn-field">
                <label>Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div className="wn-field">
                  <label>Display Name</label>
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Alex"
                  />
                </div>
                <div className="wn-field">
                  <label>Password (min 6)</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    minLength={6}
                    required
                  />
                </div>
              </div>
            </>
          )}
          {error && <div style={{ color: '#e11d48', fontSize: '0.78rem', fontWeight: 700 }}>{error}</div>}
          <button type="submit" className="wn-btn wn-btn-brand" disabled={submitting} style={{ padding: '10px 14px' }}>
            {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In to SHOPON' : 'Register & Sign In'}
          </button>
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: '1px solid var(--border-light)', paddingTop: 10 }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--muted-light)' }}>
            ONE-TAP DEMO ACCOUNTS (password: shopon1234)
          </div>
          {users.map((u) => (
            <button
              key={u.id}
              type="button"
              className="wn-btn"
              onClick={async () => {
                setError(null);
                setSubmitting(true);
                try {
                  await onDemoLogin(u);
                  onClose();
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Switch failed');
                } finally {
                  setSubmitting(false);
                }
              }}
              style={{
                justifyContent: 'space-between',
                borderRadius: 12,
                padding: '8px 11px',
                borderColor: currentUser?.id === u.id ? 'var(--brand-accent)' : 'var(--border-light)',
                background: currentUser?.id === u.id ? '#fff1f5' : '#ffffff',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span className="avatar-circle" style={{ width: 22, height: 22, fontSize: '0.7rem', background: u.avatarColor }}>
                  {u.username[0].toUpperCase()}
                </span>
                <span>@{u.username}</span>
                <span className="tag-pill">{u.role}</span>
              </span>
              <span style={{ fontWeight: 800 }}>{formatMoney(u.balanceCents)}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
