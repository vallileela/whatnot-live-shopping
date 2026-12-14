import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, LogOut, MapPin, Package, PlusCircle, Server, Shield, ShoppingBag, Store, Trash2, Wallet } from 'lucide-react';
import { api, formatMoney, getApiBaseUrl, setCustomApiBaseUrl } from '../lib/api';
import { Product, ShippingAddress, User } from '../types';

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
  const [addresses, setAddresses] = useState<ShippingAddress[]>([]);
  const [displayName, setDisplayName] = useState(currentUser?.displayName || '');
  const [bio, setBio] = useState(currentUser?.bio || '');
  const [storeName, setStoreName] = useState(currentUser?.storeName || '');
  const [storeLocation, setStoreLocation] = useState(currentUser?.storeLocation || '');
  const [shippingPolicy, setShippingPolicy] = useState(currentUser?.shippingPolicy || '');
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrName, setAddrName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrLine1, setAddrLine1] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('');
  const [addrPostal, setAddrPostal] = useState('');
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDisplayName(currentUser?.displayName || '');
    setBio(currentUser?.bio || '');
    setStoreName(currentUser?.storeName || currentUser?.displayName || '');
    setStoreLocation(currentUser?.storeLocation || '');
    setShippingPolicy(currentUser?.shippingPolicy || '');
    setAddrName(currentUser?.displayName || '');
    if (currentUser) {
      api.getWishlist().then(setWishlist).catch(() => {});
      api.getAddresses().then(setAddresses).catch(() => {});
    } else {
      setWishlist([]);
      setAddresses([]);
    }
  }, [currentUser]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSaving(true);
    try {
      const updated = await api.updateMe({
        displayName,
        bio,
        ...(currentUser?.role === 'seller' || currentUser?.role === 'admin'
          ? { storeName, storeLocation, shippingPolicy }
          : {}),
      });
      onUserUpdated(updated);
      setSavedMsg('Profile saved!');
      setTimeout(() => setSavedMsg(null), 2000);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    try {
      await api.createAddress({
        label: addrLabel,
        fullName: addrName,
        phone: addrPhone,
        line1: addrLine1,
        city: addrCity,
        state: addrState,
        postalCode: addrPostal,
        isDefault: addresses.length === 0,
      });
      setAddrLine1('');
      setAddrCity('');
      setAddrState('');
      setAddrPostal('');
      setAddresses(await api.getAddresses());
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save address');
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
          {(currentUser.role === 'seller' || currentUser.role === 'admin') && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div className="wn-field">
                  <label>Store Name</label>
                  <input value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="Your Store Name" />
                </div>
                <div className="wn-field">
                  <label>Store Location</label>
                  <input value={storeLocation} onChange={(e) => setStoreLocation(e.target.value)} placeholder="City, State" />
                </div>
              </div>
              <div className="wn-field">
                <label>Shipping Policy</label>
                <input value={shippingPolicy} onChange={(e) => setShippingPolicy(e.target.value)} placeholder="Handling & courier policy" />
              </div>
            </>
          )}
          {saveError && <div style={{ color: '#e11d48', fontSize: '0.78rem', fontWeight: 700 }}>{saveError}</div>}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="submit" className="wn-btn wn-btn-dark" disabled={saving}>
              {saving ? 'Saving...' : 'Save Profile'}
            </button>
            {savedMsg && <span className="tag-pill sold">{savedMsg}</span>}
          </div>
        </form>
      </div>

      {/* Saved Shipping Addresses */}
      <div className="wn-card-light" style={{ gap: 10 }}>
        <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
          <MapPin size={14} color="#ff245b" /> Shipping Addresses ({addresses.length})
        </div>
        {addresses.map((a) => (
          <div
            key={a.id}
            style={{
              padding: 9,
              borderRadius: 10,
              background: 'var(--surface-light)',
              border: a.isDefault ? '1.5px solid var(--brand-accent)' : '1px solid var(--border-light)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <div style={{ fontSize: '0.78rem' }}>
              <strong>{a.label}</strong> {a.isDefault && <span className="tag-pill sold">DEFAULT</span>}
              <div>{a.fullName}{a.phone ? ` · ${a.phone}` : ''}</div>
              <div style={{ color: 'var(--muted-light)' }}>{a.line1}, {a.city} {a.state} {a.postalCode}</div>
            </div>
            <div style={{ display: 'flex', gap: 5 }}>
              {!a.isDefault && (
                <button
                  type="button"
                  className="wn-btn"
                  style={{ padding: '4px 8px', fontSize: '0.7rem' }}
                  onClick={async () => {
                    await api.setDefaultAddress(a.id);
                    setAddresses(await api.getAddresses());
                  }}
                >
                  Set Default
                </button>
              )}
              <button
                type="button"
                className="wn-btn"
                style={{ padding: '4px 7px', color: '#e11d48' }}
                aria-label="Delete address"
                onClick={async () => {
                  await api.deleteAddress(a.id);
                  setAddresses(await api.getAddresses());
                }}
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        ))}
        <form onSubmit={handleAddAddress} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8 }}>
            <div className="wn-field">
              <label>Label</label>
              <input value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} placeholder="Home" />
            </div>
            <div className="wn-field">
              <label>Recipient</label>
              <input value={addrName} onChange={(e) => setAddrName(e.target.value)} required />
            </div>
          </div>
          <div className="wn-field">
            <label>Phone</label>
            <input value={addrPhone} onChange={(e) => setAddrPhone(e.target.value)} placeholder="+1 555..." />
          </div>
          <div className="wn-field">
            <label>Street Address</label>
            <input value={addrLine1} onChange={(e) => setAddrLine1(e.target.value)} placeholder="Street & Apt" required />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8 }}>
            <div className="wn-field">
              <label>City</label>
              <input value={addrCity} onChange={(e) => setAddrCity(e.target.value)} required />
            </div>
            <div className="wn-field">
              <label>State</label>
              <input value={addrState} onChange={(e) => setAddrState(e.target.value)} />
            </div>
          </div>
          <div className="wn-field">
            <label>Postal Code</label>
            <input value={addrPostal} onChange={(e) => setAddrPostal(e.target.value)} required />
          </div>
          <button type="submit" className="wn-btn" style={{ alignSelf: 'flex-start' }}>
            + Add Address
          </button>
        </form>
      </div>

      <div className="wn-card-light">
        <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Bookmark size={14} color="#ff245b" /> Wishlist ({wishlist.length})
          </span>
          <Link to="/browse" style={{ fontSize: '0.74rem', color: 'var(--brand-accent)', fontWeight: 700 }}>
            Browse Catalog
          </Link>
        </div>
        {wishlist.length === 0 ? (
          <div style={{ fontSize: '0.8rem', color: 'var(--muted-light)' }}>
            Save favorite items from product pages to find them here anytime.
          </div>
        ) : (
          wishlist.map((p) => (
            <Link key={p.id} to={`/products/${p.id}`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', paddingTop: 6, borderTop: '1px solid var(--border-light)' }}>
              <span>{p.title}</span>
              <strong>{formatMoney(p.priceCents)}</strong>
            </Link>
          ))
        )}
      </div>

      <details className="wn-card-light" style={{ padding: '10px 14px' }}>
        <summary
          style={{
            fontWeight: 700,
            fontSize: '0.8rem',
            color: 'var(--muted-light)',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            cursor: 'pointer',
            listStyle: 'none',
          }}
        >
          <Server size={14} /> Advanced: Server Connection ({apiUrl || 'Same Origin'})
        </summary>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              placeholder="http://192.168.1.7:4000 or Render URL"
              style={{
                flex: 1,
                minWidth: 0,
                background: 'var(--surface-light)',
                border: '1px solid var(--border-light)',
                borderRadius: 10,
                padding: '7px 10px',
                fontSize: '0.78rem',
              }}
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
      </details>
    </div>
  );
};
