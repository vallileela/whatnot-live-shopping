import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, PlusCircle, RefreshCw, Server, Shield, Wallet } from 'lucide-react';
import { api, formatMoney, getApiBaseUrl, setCustomApiBaseUrl } from '../lib/api';
import { Product, User } from '../types';

interface ProfilePageProps {
  currentUser: User | null;
  users: User[];
  onDemoLogin: (user: User) => Promise<void>;
  onTopUp: () => void;
  onOpenAuth: () => void;
  onUserUpdated: (user: User) => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  currentUser,
  users,
  onDemoLogin,
  onTopUp,
  onOpenAuth,
  onUserUpdated,
}) => {
  const [wishlist, setWishlist] = useState<Product[]>([]);
  const [displayName, setDisplayName] = useState(currentUser?.displayName || '');
  const [bio, setBio] = useState(currentUser?.bio || '');
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(currentUser?.displayName || '');
    setBio(currentUser?.bio || '');
    if (currentUser) {
      api.getWishlist().then(setWishlist).catch(() => {});
    } else {
      setWishlist([]);
    }
  }, [currentUser]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await api.updateMe({ displayName, bio });
    onUserUpdated(updated);
    setSavedMsg('Profile saved!');
    setTimeout(() => setSavedMsg(null), 2000);
  };

  return (
    <div className="mobile-feed-body">
      {currentUser ? (
        <div className="wn-card-light">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span
                className="avatar-circle"
                style={{ width: 52, height: 52, fontSize: '1.3rem', background: currentUser.avatarColor }}
              >
                {currentUser.username[0].toUpperCase()}
              </span>
              <div>
                <div style={{ fontWeight: 900, fontSize: '1.05rem' }}>{currentUser.displayName}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--muted-light)' }}>
                  @{currentUser.username} · <span className="tag-pill">{currentUser.role}</span>
                </div>
              </div>
            </div>
            {currentUser.role === 'admin' && (
              <Link to="/admin" className="wn-btn wn-btn-brand" style={{ padding: '6px 11px', fontSize: '0.74rem' }}>
                <Shield size={13} /> Admin
              </Link>
            )}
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
                SHOPON WALLET BALANCE
              </div>
              <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#ffe600', marginTop: 2 }}>
                {formatMoney(currentUser.balanceCents)}
              </div>
            </div>
            <button type="button" className="wn-btn wn-btn-brand" onClick={onTopUp}>
              <PlusCircle size={14} /> +$500
            </button>
          </div>

          <form onSubmit={saveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="wn-field">
              <label>Display Name</label>
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>
            <div className="wn-field">
              <label>Bio</label>
              <input value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Tell buyers & sellers about you" />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button type="submit" className="wn-btn wn-btn-dark">Save Profile</button>
              {savedMsg && <span className="tag-pill sold">{savedMsg}</span>}
            </div>
          </form>
        </div>
      ) : (
        <div className="wn-card-light">
          <h3 style={{ margin: 0 }}>Sign In to SHOPON</h3>
          <button type="button" className="wn-btn wn-btn-brand" onClick={onOpenAuth}>
            Sign In / Register
          </button>
        </div>
      )}

      {wishlist.length > 0 && (
        <div className="wn-card-light">
          <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Bookmark size={14} color="#ff245b" /> Wishlist ({wishlist.length})
          </div>
          {wishlist.map((p) => (
            <Link key={p.id} to={`/products/${p.id}`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', paddingTop: 6, borderTop: '1px solid var(--border-light)' }}>
              <span>{p.title}</span>
              <strong>{formatMoney(p.priceCents)}</strong>
            </Link>
          ))}
        </div>
      )}

      <div className="wn-card-light">
        <div style={{ fontWeight: 800, fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: 6 }}>
          <RefreshCw size={14} /> Quick Switch Demo Accounts
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {users.map((u) => (
            <button
              key={u.id}
              type="button"
              className="wn-btn"
              onClick={() => onDemoLogin(u)}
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
        <button type="button" className="wn-btn" onClick={onOpenAuth}>
          Email/Password Login & Register
        </button>
      </div>

      <div className="wn-card-light">
        <div style={{ fontWeight: 800, fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: 6 }}>
          <Server size={14} /> Backend API Endpoint (Mobile / LAN)
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            value={apiUrl}
            onChange={(e) => setApiUrl(e.target.value)}
            placeholder="http://192.168.1.7:4000 or Render URL"
            style={{ flex: 1, background: 'var(--surface-light)', border: '1px solid var(--border-light)', borderRadius: 10, padding: '7px 10px', fontSize: '0.78rem' }}
          />
          <button
            type="button"
            className="wn-btn wn-btn-brand"
            onClick={() => {
              setCustomApiBaseUrl(apiUrl);
              window.location.reload();
            }}
          >
            Apply
          </button>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="wn-btn"
            style={{ fontSize: '0.72rem', padding: '5px 10px' }}
            onClick={() => {
              setCustomApiBaseUrl('https://whatnot-live-backend.onrender.com');
              window.location.reload();
            }}
          >
            Use Render Cloud
          </button>
          <button
            type="button"
            className="wn-btn"
            style={{ fontSize: '0.72rem', padding: '5px 10px' }}
            onClick={() => {
              setCustomApiBaseUrl('');
              window.location.reload();
            }}
          >
            Reset Default
          </button>
        </div>
      </div>
    </div>
  );
};
