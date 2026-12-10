import React, { useState } from 'react';
import { X } from 'lucide-react';
import { User, UserRole } from '../types';
import { formatMoney } from '../lib/api';

interface AuthModalProps {
  users: User[];
  currentUser: User | null;
  onSelectUser: (user: User) => void;
  onCreateOrLogin: (username: string, displayName: string, role: UserRole) => Promise<void>;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  users,
  currentUser,
  onSelectUser,
  onCreateOrLogin,
  onClose,
}) => {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('buyer');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onCreateOrLogin(username, displayName || username, role);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel light" onClick={(e) => e.stopPropagation()} style={{ maxHeight: '86%' }}>
        <div className="sheet-handle" />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>Switch Account</h3>
          <button type="button" className="wn-btn" onClick={onClose} style={{ padding: '5px 8px' }}>
            <X size={15} />
          </button>
        </div>

        <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--muted-light)' }}>
          Open two browser tabs—pick a <strong>seller</strong> in one and a <strong>buyer</strong> in the other for live streaming & bidding.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {users.map((u) => (
            <button
              key={u.id}
              type="button"
              className="wn-btn"
              onClick={() => {
                onSelectUser(u);
                onClose();
              }}
              style={{
                justifyContent: 'space-between',
                borderRadius: 12,
                padding: '9px 11px',
                borderColor: currentUser?.id === u.id ? '#111216' : 'var(--border-light)',
                background: currentUser?.id === u.id ? '#fefce8' : '#ffffff',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span className="avatar-circle" style={{ width: 24, height: 24, fontSize: '0.72rem', background: u.avatarColor }}>
                  {u.username[0].toUpperCase()}
                </span>
                <span>@{u.username}</span>
                <span className="tag-pill">{u.role}</span>
              </span>
              <span style={{ fontWeight: 800 }}>{formatMoney(u.balanceCents)}</span>
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid var(--border-light)', paddingTop: 10 }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--muted-light)' }}>
            CREATE / SIGN IN WITH HANDLE
          </div>
          <div className="wn-field">
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username (e.g. slab_king)"
              required
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 8 }}>
            <div className="wn-field">
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Display name"
              />
            </div>
            <div className="wn-field">
              <select value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
                <option value="buyer">Buyer</option>
                <option value="seller">Seller</option>
              </select>
            </div>
          </div>
          {error && <div style={{ color: '#e11d48', fontSize: '0.78rem', fontWeight: 700 }}>{error}</div>}
          <button type="submit" className="wn-btn wn-btn-yellow" disabled={submitting} style={{ padding: '10px 14px' }}>
            {submitting ? 'Signing in...' : 'Continue'}
          </button>
        </form>
      </div>
    </div>
  );
};
