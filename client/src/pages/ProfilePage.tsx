import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, LogOut, Package, PlusCircle, Server, Shield, ShoppingBag, Store, Wallet } from 'lucide-react';
import { api, formatMoney, getApiBaseUrl, setCustomApiBaseUrl } from '../lib/api';
import { Product, User } from '../types';

interface ProfilePageProps {
  currentUser: User | null;
  onTopUp: () => Promise<void> | void;
  onLogout: () => void;
  onUserUpdated: (user: User) => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  currentUser,
  onTopUp,
  onLogout,
  onUserUpdated,
}) => {
  const [wishlist, setWishlist] = useState<Product[]>([]);
  const [displayName, setDisplayName] = useState(currentUser?.displayName || '');
  const [bio, setBio] = useState(currentUser?.bio || '');
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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
    setSaveError(null);
    setSaving(true);
    try {
      const updated = await api.updateMe({ displayName, bio });
      onUserUpdated(updated);
      setSavedMsg('Profile saved!');
      setTimeout(() => setSavedMsg(null), 2000);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  };

  if (!currentUser) {
    return null;
  }

  return (
    <div className="mobile-feed-body">
      <div className="wn-card-light">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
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
                @{currentUser.username} · <span className="tag-pill">{currentUser.role.toUpperCase()}</span>
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)', marginTop: 2 }}>{currentUser.email}</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {currentUser.role === 'admin' && (
              <Link to="/admin" className="wn-btn wn-btn-brand" style={{ padding: '6px 11px', fontSize: '0.74rem' }}>
                <Shield size={13} /> Admin
              </Link>
            )}
            <button
              type="button"
              className="wn-btn"
              onClick={onLogout}
              style={{
                padding: '7px 12px',
                fontSize: '0.76rem',
                color: '#e11d48',
                borderColor: '#fecdd3',
                background: '#fff1f2',
              }}
            >
              <LogOut size={13} /> Log Out
            </button>
          </div>
        </div>

        {/* Role-Separated Quick Dashboard Links */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {currentUser.role === 'seller' || currentUser.role === 'admin' ? (
            <Link to="/studio" className="wn-btn wn-btn-brand" style={{ flex: 1 }}>
              <Store size={14} /> Open Seller Studio
            </Link>
          ) : (
            <>
              <Link to="/orders" className="wn-btn" style={{ flex: 1 }}>
                <Package size={14} /> My Orders
              </Link>
              <Link to="/cart" className="wn-btn" style={{ flex: 1 }}>
                <ShoppingBag size={14} /> Cart & Checkout
              </Link>
            </>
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
          <button type="button" className="wn-btn wn-btn-brand" onClick={() => void onTopUp()}>
            <PlusCircle size={14} /> +$500
          </button>
        </div>

        <form onSubmit={saveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="wn-field">
            <label>Display Name</label>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
          </div>
          <div className="wn-field">
            <label>Bio</label>
            <input value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Tell buyers & sellers about you" />
          </div>
          {saveError && <div style={{ color: '#e11d48', fontSize: '0.78rem', fontWeight: 700 }}>{saveError}</div>}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="submit" className="wn-btn wn-btn-dark" disabled={saving}>
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
            {savedMsg && <span className="tag-pill sold">{savedMsg}</span>}
          </div>
        </form>
      </div>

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
