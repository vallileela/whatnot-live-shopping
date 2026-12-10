import React from 'react';
import { PlusCircle, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import { User } from '../types';
import { formatMoney } from '../lib/api';

interface ProfilePageProps {
  currentUser: User | null;
  users: User[];
  onSelectUser: (user: User) => void;
  onTopUp: () => void;
  onOpenAuth: () => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  currentUser,
  users,
  onSelectUser,
  onTopUp,
  onOpenAuth,
}) => {
  return (
    <div className="mobile-feed-body">
      {currentUser ? (
        <div className="wn-card-light">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span
              className="avatar-circle"
              style={{ width: 52, height: 52, fontSize: '1.3rem', background: currentUser.avatarColor }}
            >
              {currentUser.username[0].toUpperCase()}
            </span>
            <div>
              <div style={{ fontWeight: 900, fontSize: '1.05rem' }}>{currentUser.displayName}</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--muted-light)' }}>
                @{currentUser.username} · <span className="tag-pill">{currentUser.role}</span>
              </div>
            </div>
          </div>

          <div
            style={{
              background: '#111216',
              color: '#ffffff',
              borderRadius: 12,
              padding: 14,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                <Wallet size={12} color="#ffe600" />
                DEMO WALLET BALANCE
              </div>
              <div style={{ fontSize: '1.35rem', fontWeight: 900, color: 'var(--accent)', marginTop: 2 }}>
                {formatMoney(currentUser.balanceCents)}
              </div>
            </div>
            <button type="button" className="wn-btn wn-btn-yellow" onClick={onTopUp}>
              <PlusCircle size={14} />
              +$500
            </button>
          </div>
        </div>
      ) : (
        <div className="wn-card-light">
          <h3 style={{ margin: 0 }}>Sign In</h3>
          <button type="button" className="wn-btn wn-btn-yellow" onClick={onOpenAuth}>
            Choose or Create Account
          </button>
        </div>
      )}

      <div className="wn-card-light">
        <div style={{ fontWeight: 800, fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: 6 }}>
          <RefreshCw size={14} />
          Quick Switch Demo Accounts
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {users.map((u) => (
            <button
              key={u.id}
              type="button"
              className="wn-btn"
              onClick={() => onSelectUser(u)}
              style={{
                justifyContent: 'space-between',
                borderRadius: 12,
                padding: '9px 11px',
                borderColor: currentUser?.id === u.id ? '#111216' : 'var(--border-light)',
                background: currentUser?.id === u.id ? '#fefce8' : '#ffffff',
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

        <button type="button" className="wn-btn" onClick={onOpenAuth}>
          <ShieldCheck size={14} />
          Create Custom Handle
        </button>
      </div>
    </div>
  );
};
