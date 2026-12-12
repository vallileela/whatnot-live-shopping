import React, { useState } from 'react';
import { X } from 'lucide-react';
import { UserRole } from '../types';
import { useBackOverlay } from '../lib/backNav';

interface AuthModalProps {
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

  useBackOverlay(true, onClose);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await onLogin(identifier.trim(), password);
      } else {
        await onRegister({
          username: username.trim(),
          email: email.trim(),
          password,
          displayName: displayName.trim() || username.trim(),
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
          <button type="button" className="wn-btn" onClick={onClose} style={{ padding: '5px 8px' }} aria-label="Close">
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
                  placeholder="Enter your email or username"
                  required
                />
              </div>
              <div className="wn-field">
                <label>Password</label>
                <input
                  type="password"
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
                    placeholder="Your Name"
                  />
                </div>
                <div className="wn-field">
                  <label>Password (min 6)</label>
                  <input
                    type="password"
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
          {error && <div style={{ color: '#e11d48', fontSize: '0.78rem', fontWeight: 700 }}>{error}</div>}
          <button type="submit" className="wn-btn wn-btn-brand" disabled={submitting} style={{ padding: '10px 14px' }}>
            {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In to SHOPON' : 'Register & Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
};
