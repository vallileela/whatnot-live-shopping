import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Bookmark,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CreditCard,
  HelpCircle,
  Lock,
  Package,
  PlusCircle,
  Server,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { api, formatMoney, getApiBaseUrl, setCustomApiBaseUrl } from '../lib/api';
import { useBackOverlay } from '../lib/backNav';
import { Product, ShippingAddress, User } from '../types';

export type AccountSubView =
  | 'profile'
  | 'referrals'
  | 'account-health'
  | 'payments-shipping'
  | 'add-payment'
  | 'addresses'
  | 'notifications-settings'
  | 'account-controls'
  | 'change-email'
  | 'change-password'
  | 'passkey'
  | 'preferences'
  | 'contact'
  | 'order-issues'
  | 'reports'
  | 'tax'
  | 'privacy'
  | 'terms'
  | 'faq';

interface SubHeaderProps {
  title: string;
  onBack: () => void;
  rightEl?: React.ReactNode;
}

const SubHeader: React.FC<SubHeaderProps> = ({ title, onBack, rightEl }) => (
  <div className="wn-sub-header">
    <button type="button" className="wn-sub-back" onClick={onBack} aria-label="Back to Account">
      <ChevronLeft size={21} color="#111216" />
    </button>
    <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 900, flex: 1, textAlign: 'center', color: '#111216' }}>
      {title}
    </h2>
    <div style={{ width: 34, display: 'flex', justifyContent: 'flex-end' }}>{rightEl}</div>
  </div>
);

interface AccountSubViewsProps {
  subView: AccountSubView;
  setSubView: (v: AccountSubView | null) => void;
  currentUser: User;
  wishlist: Product[];
  addresses: ShippingAddress[];
  onRefreshAddresses: () => Promise<void>;
  onTopUp: () => Promise<void> | void;
  onUserUpdated: (user: User) => void;
  onLogout: () => void;
}

export const AccountSubViews: React.FC<AccountSubViewsProps> = ({
  subView,
  setSubView,
  currentUser,
  wishlist,
  addresses,
  onRefreshAddresses,
  onTopUp,
  onUserUpdated,
  onLogout,
}) => {
  const navigate = useNavigate();

  // Profile / Seller Store Edit state
  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [bio, setBio] = useState(currentUser.bio || '');
  const [storeName, setStoreName] = useState(currentUser.storeName || currentUser.displayName);
  const [storeLocation, setStoreLocation] = useState(currentUser.storeLocation || '');
  const [shippingPolicy, setShippingPolicy] = useState(currentUser.shippingPolicy || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  // Address Form state
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrName, setAddrName] = useState(currentUser.displayName || '');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrLine1, setAddrLine1] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('');
  const [addrPostal, setAddrPostal] = useState('');
  const [addrDefault, setAddrDefault] = useState(addresses.length === 0);
  const [addrBusy, setAddrBusy] = useState(false);

  // Controls / Preferences / Notifications persisted locally per user
  const prefsKey = `shopon_prefs_${currentUser.id}`;
  const [prefs, setPrefs] = useState<Record<string, boolean | string>>(() => {
    try {
      const raw = localStorage.getItem(prefsKey);
      return raw
        ? JSON.parse(raw)
        : {
            country: 'India',
            sensitiveContent: false,
            syncContacts: true,
            auctionHaptics: true,
            communityBoost: true,
            notifAuctions: true,
            notifPurchases: true,
            notifFollowed: true,
            notifShows: true,
            notifOrders: true,
          };
    } catch {
      return { country: 'India', auctionHaptics: true, notifAuctions: true };
    }
  });

  const updatePref = (key: string, val: boolean | string) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: val };
      try {
        localStorage.setItem(prefsKey, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  // Account Controls Tab
  const [controlTab, setControlTab] = useState<'watch' | 'spend' | 'settings'>('watch');

  // Password Change state
  const [resetCodeSent, setResetCodeSent] = useState(false);
  const [resetCode, setResetCode] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passMsg, setPassMsg] = useState<string | null>(null);

  // Report state
  const [reportReason, setReportReason] = useState('');
  const [reportTarget, setReportTarget] = useState('order_support');
  const [reportSent, setReportSent] = useState(false);

  // Server Endpoint state
  const [apiUrl, setApiUrl] = useState(getApiBaseUrl());

  // Payment Method Bottom Sheets (only stores non-sensitive masked labels like "Visa •••• 4242")
  const [paySheet, setPaySheet] = useState<'card' | 'paypal' | 'gpay' | null>(null);
  useBackOverlay(paySheet !== null, () => setPaySheet(null));
  const savedMethodsKey = `shopon_saved_pay_${currentUser.id}`;
  const [savedMethods, setSavedMethods] = useState<Array<{ id: string; kind: string; label: string }>>(() => {
    try {
      const raw = localStorage.getItem(savedMethodsKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [cardInput, setCardInput] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');
  const [cardCountry, setCardCountry] = useState('India');
  const [paypalEmail, setPaypalEmail] = useState(currentUser.email || '');
  const [upiId, setUpiId] = useState('');

  const addSavedMethod = (kind: string, label: string) => {
    const next = [...savedMethods, { id: `${Date.now()}`, kind, label }];
    setSavedMethods(next);
    try {
      localStorage.setItem(savedMethodsKey, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };
  const removeSavedMethod = (id: string) => {
    const next = savedMethods.filter((m) => m.id !== id);
    setSavedMethods(next);
    try {
      localStorage.setItem(savedMethodsKey, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  // FAQ Accordion State
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileErr(null);
    setSavingProfile(true);
    try {
      const updated = await api.updateMe({
        displayName,
        bio,
        ...(currentUser.role === 'seller' || currentUser.role === 'admin'
          ? { storeName, storeLocation, shippingPolicy }
          : {}),
      });
      onUserUpdated(updated);
      setProfileMsg('Profile saved!');
      setTimeout(() => setProfileMsg(null), 2000);
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Failed to save profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddrBusy(true);
    setProfileErr(null);
    try {
      await api.createAddress({
        label: addrLabel || 'Home',
        fullName: addrName,
        phone: addrPhone,
        line1: addrLine1,
        city: addrCity,
        state: addrState,
        postalCode: addrPostal,
        isDefault: addrDefault || addresses.length === 0,
      });
      setAddrLine1('');
      setAddrCity('');
      setAddrState('');
      setAddrPostal('');
      await onRefreshAddresses();
      setProfileMsg('Address saved!');
      setTimeout(() => setProfileMsg(null), 2000);
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Failed to save address');
    } finally {
      setAddrBusy(false);
    }
  };

  if (subView === 'profile') {
    return (
      <div className="mobile-feed-body">
        <SubHeader title="Edit Profile" onBack={() => setSubView(null)} />
        <div className="wn-card-light">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span
              className="avatar-circle"
              style={{
                width: 54,
                height: 54,
                fontSize: '1.35rem',
                background: currentUser.avatarColor || 'var(--brand-gradient)',
              }}
            >
              {currentUser.username[0].toUpperCase()}
            </span>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 900, fontSize: '1rem' }}>{currentUser.displayName}</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--muted-light)' }}>
                @{currentUser.username} · {currentUser.role.toUpperCase()}
              </div>
            </div>
            {(currentUser.role === 'seller' || currentUser.role === 'admin') && (
              <Link to={`/sellers/${currentUser.id}`} className="wn-btn" style={{ fontSize: '0.74rem' }}>
                Public Store
              </Link>
            )}
          </div>

          <form onSubmit={saveProfile} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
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
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8 }}>
                  <div className="wn-field">
                    <label>Store Name</label>
                    <input value={storeName} onChange={(e) => setStoreName(e.target.value)} />
                  </div>
                  <div className="wn-field">
                    <label>Store Location</label>
                    <input value={storeLocation} onChange={(e) => setStoreLocation(e.target.value)} />
                  </div>
                </div>
                <div className="wn-field">
                  <label>Shipping Policy</label>
                  <input value={shippingPolicy} onChange={(e) => setShippingPolicy(e.target.value)} />
                </div>
              </>
            )}
            {profileErr && <div style={{ color: '#e11d48', fontSize: '0.78rem', fontWeight: 700 }}>{profileErr}</div>}
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button type="submit" className="wn-btn wn-btn-brand" disabled={savingProfile} style={{ padding: '10px 18px' }}>
                {savingProfile ? 'Saving...' : 'Save Profile'}
              </button>
              {profileMsg && <span className="tag-pill sold">{profileMsg}</span>}
            </div>
          </form>
        </div>

        <div className="wn-card-light">
          <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Bookmark size={14} color="#ff245b" /> Saved Wishlist ({wishlist.length})
            </span>
            <Link to="/browse" style={{ fontSize: '0.74rem', color: '#ff245b', fontWeight: 800 }}>
              Explore Drops
            </Link>
          </div>
          {wishlist.length === 0 ? (
            <div style={{ fontSize: '0.8rem', color: 'var(--muted-light)' }}>
              Tap the bookmark icon on any SHOPON listing to save it here.
            </div>
          ) : (
            wishlist.map((p) => (
              <Link
                key={p.id}
                to={`/products/${p.id}`}
                style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', paddingTop: 6, borderTop: '1px solid var(--border-light)' }}
              >
                <span>{p.title}</span>
                <strong>{formatMoney(p.priceCents)}</strong>
              </Link>
            ))
          )}
        </div>
      </div>
    );
  }

  if (subView === 'account-health') {
    return (
      <div className="mobile-feed-body">
        <SubHeader title="Account Health" onBack={() => setSubView(null)} />
        <div className="wn-card-light" style={{ padding: 18, gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontWeight: 900, fontSize: '1.05rem' }}>Account Activity</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--muted-light)', marginTop: 2 }}>
                A look at policy-related SHOPON account standing
              </div>
            </div>
            <span className="tag-pill sold" style={{ fontSize: '0.72rem', padding: '4px 10px' }}>
              Healthy
            </span>
          </div>
          <p style={{ margin: 0, fontSize: '0.82rem', color: '#4b5563', lineHeight: 1.45 }}>
            This section tracks changes to your SHOPON account, including policy notices and Community Guidelines standing.
          </p>
          <div
            style={{
              background: 'linear-gradient(135deg, #fff5f7 0%, #fffbeb 100%)',
              border: '1px solid #fecdd3',
              borderRadius: 16,
              padding: '28px 16px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: 12,
            }}
          >
            <img
              src="/shopon-icon-192.png"
              alt="SHOPON"
              style={{
                width: 68,
                height: 68,
                borderRadius: 18,
                boxShadow: '0 8px 20px rgba(255, 36, 91, 0.25)',
                border: '2px solid #ffe600',
              }}
            />
            <div style={{ fontWeight: 900, fontSize: '1rem', color: '#111216' }}>
              Everything looks clean!
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--muted-light)' }}>
              No policy violations or restrictions on @{currentUser.username}.
            </div>
          </div>
          <button type="button" className="wn-btn wn-btn-brand" style={{ height: 44 }} onClick={() => setSubView(null)}>
            Done
          </button>
        </div>
      </div>
    );
  }

  if (subView === 'payments-shipping') {
    return (
      <div className="mobile-feed-body">
        <SubHeader title="Payments & Shipping" onBack={() => setSubView(null)} />
        <div
          style={{
            background: '#111216',
            color: '#ffffff',
            borderRadius: 16,
            padding: 16,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            boxShadow: '0 10px 24px rgba(17, 18, 22, 0.16)',
          }}
        >
          <div>
            <div style={{ fontSize: '0.72rem', color: '#ffe600', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Wallet size={13} /> SHOPON WALLET BALANCE
            </div>
            <div style={{ fontSize: '1.45rem', fontWeight: 900, marginTop: 2 }}>
              {formatMoney(currentUser.balanceCents)}
            </div>
          </div>
          <button type="button" className="wn-btn wn-btn-brand" onClick={() => void onTopUp()}>
            <PlusCircle size={14} /> +$500 Test Credit
          </button>
        </div>

        <div style={{ fontSize: '0.8rem', color: 'var(--muted-light)', lineHeight: 1.45 }}>
          Manage your default payment and shipping methods for instant Buy-Now checkout and live auction wins.
        </div>

        <div className="wn-card-light" style={{ padding: 0, overflow: 'hidden', gap: 0 }}>
          <button type="button" className="wn-account-row" onClick={() => setSubView('addresses')}>
            <span className="wn-account-icon-circle"><Truck size={18} /></span>
            <div className="wn-account-row-text">
              <strong>Shipping Address</strong>
              <span>{addresses.length > 0 ? `${addresses[0].line1}, ${addresses[0].city}` : 'Set your shipping address'}</span>
            </div>
            <ChevronRight size={17} color="#9ca3af" />
          </button>
          <button type="button" className="wn-account-row" style={{ borderBottom: 'none' }} onClick={() => setSubView('add-payment')}>
            <span className="wn-account-icon-circle"><CreditCard size={18} /></span>
            <div className="wn-account-row-text">
              <strong>Payment</strong>
              <span>
                {savedMethods.length > 0
                  ? `${savedMethods.length} method(s): ${savedMethods[0].label}`
                  : 'Add Card, PayPal, Google Pay or Razorpay'}
              </span>
            </div>
            <ChevronRight size={17} color="#9ca3af" />
          </button>
        </div>

        {savedMethods.length > 0 && (
          <div className="wn-card-light">
            <div style={{ fontWeight: 800, fontSize: '0.84rem' }}>Saved Payment Labels (Test Mode)</div>
            {savedMethods.map((m) => (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: 'var(--surface-light)',
                  fontSize: '0.8rem',
                }}
              >
                <div>
                  <strong>{m.kind}</strong> · <span style={{ color: '#4b5563' }}>{m.label}</span>
                </div>
                <button
                  type="button"
                  className="wn-btn"
                  style={{ padding: '4px 7px', color: '#e11d48' }}
                  aria-label="Remove payment method"
                  onClick={() => removeSavedMethod(m.id)}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (subView === 'add-payment') {
    const submitCard = (e: React.FormEvent) => {
      e.preventDefault();
      const digits = cardInput.replace(/\D/g, '');
      const last4 = digits.length >= 4 ? digits.slice(-4) : '4242';
      const brand = digits.startsWith('5') ? 'Mastercard' : digits.startsWith('3') ? 'Amex' : 'Visa';
      addSavedMethod('Card', `${brand} •••• ${last4} (${cardCountry})`);
      setCardInput('');
      setCardExpiry('');
      setCardCvc('');
      setPaySheet(null);
      setSubView('payments-shipping');
    };

    const submitPaypal = (e: React.FormEvent) => {
      e.preventDefault();
      addSavedMethod('PayPal', paypalEmail.trim() || currentUser.email);
      setPaySheet(null);
      setSubView('payments-shipping');
    };

    const submitGpay = (e: React.FormEvent) => {
      e.preventDefault();
      addSavedMethod('Google Pay / UPI', upiId.trim() || `${currentUser.username}@okaxis`);
      setUpiId('');
      setPaySheet(null);
      setSubView('payments-shipping');
    };

    return (
      <div className="mobile-feed-body">
        <SubHeader title="Add Payment Method" onBack={() => setSubView('payments-shipping')} />

        <div className="wn-card-light" style={{ padding: 0, overflow: 'hidden', gap: 0 }}>
          <button type="button" className="wn-account-row" onClick={() => setPaySheet('card')}>
            <span className="wn-account-icon-circle"><CreditCard size={18} /></span>
            <div className="wn-account-row-text">
              <strong>Credit or Debit Card</strong>
              <span>Visa, Mastercard, Amex &amp; RuPay</span>
            </div>
            <ChevronRight size={17} color="#9ca3af" />
          </button>

          <button type="button" className="wn-account-row" onClick={() => setPaySheet('gpay')}>
            <span
              style={{
                width: 36,
                height: 36,
                borderRadius: 999,
                border: '1px solid #d1d5db',
                background: '#ffffff',
                display: 'grid',
                placeItems: 'center',
                fontSize: '0.68rem',
                fontWeight: 900,
                color: '#111216',
                flexShrink: 0,
              }}
            >
              G Pay
            </span>
            <div className="wn-account-row-text">
              <strong>Google Pay</strong>
              <span>UPI &amp; Google Wallet</span>
            </div>
            <ChevronRight size={17} color="#9ca3af" />
          </button>

          <button type="button" className="wn-account-row" onClick={() => setPaySheet('paypal')}>
            <span
              style={{
                width: 36,
                height: 36,
                borderRadius: 999,
                background: '#eef4ff',
                color: '#003087',
                display: 'grid',
                placeItems: 'center',
                fontSize: '0.95rem',
                fontWeight: 900,
                fontStyle: 'italic',
                flexShrink: 0,
              }}
            >
              P
            </span>
            <div className="wn-account-row-text">
              <strong>PayPal</strong>
              <span>Fast PayPal sandbox / checkout link</span>
            </div>
            <ChevronRight size={17} color="#9ca3af" />
          </button>

          <button type="button" className="wn-account-row" style={{ borderBottom: 'none' }} onClick={() => setSubView('referrals')}>
            <span className="wn-account-icon-circle" style={{ background: '#fff1f5', color: '#ff245b' }}>
              <Wallet size={18} />
            </span>
            <div className="wn-account-row-text">
              <strong>SHOPON Wallet</strong>
              <span>Balance: {formatMoney(currentUser.balanceCents)}</span>
            </div>
            <ChevronRight size={17} color="#9ca3af" />
          </button>
        </div>

        <div style={{ textAlign: 'center', fontSize: '0.78rem', fontWeight: 800, color: '#059669', marginTop: 4 }}>
          You won&apos;t be charged until you purchase an item.
        </div>

        {/* Bottom Sheet Overlay for Card / PayPal / Google Pay */}
        {paySheet && (
          <div
            onClick={() => setPaySheet(null)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.55)',
              zIndex: 90,
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
            }}
          >
            <div
              role="dialog"
              aria-label={paySheet === 'card' ? 'Add card' : paySheet === 'paypal' ? 'Select Payment Method' : 'Google Pay UPI'}
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: 440,
                background: '#ffffff',
                borderRadius: '22px 22px 0 0',
                padding: '16px 18px max(22px, env(safe-area-inset-bottom, 0px))',
                boxShadow: '0 -12px 36px rgba(15, 23, 42, 0.24)',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <button
                  type="button"
                  onClick={() => setPaySheet(null)}
                  aria-label="Close payment sheet"
                  style={{ border: 'none', background: '#f3f4f6', width: 32, height: 32, borderRadius: 999, display: 'grid', placeItems: 'center', cursor: 'pointer' }}
                >
                  <X size={18} color="#374151" />
                </button>
                <span style={{ width: 36, height: 4, borderRadius: 999, background: '#e5e7eb' }} />
                <span style={{ width: 32 }} />
              </div>

              {paySheet === 'card' && (
                <form onSubmit={submitCard} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 900, color: '#111216' }}>Add card</h3>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 700, color: '#4b5563' }}>
                    <span>Card information</span>
                    <button
                      type="button"
                      onClick={() => {
                        setCardInput('4242 4242 4242 4242');
                        setCardExpiry('12 / 29');
                        setCardCvc('424');
                      }}
                      style={{ border: 'none', background: 'transparent', color: '#2563eb', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer', fontSize: '0.78rem' }}
                    >
                      <Camera size={14} /> Fill test card
                    </button>
                  </div>

                  <div style={{ border: '1px solid #d1d5db', borderRadius: 12, overflow: 'hidden' }}>
                    <div style={{ display: 'flex', alignItems: 'center', padding: '10px 12px', borderBottom: '1px solid #e5e7eb', gap: 8 }}>
                      <input
                        value={cardInput}
                        onChange={(e) => setCardInput(e.target.value)}
                        placeholder="Card number"
                        inputMode="numeric"
                        required
                        style={{ flex: 1, minWidth: 0, border: 'none', outline: 'none', fontSize: '15px', background: 'transparent' }}
                      />
                      <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                        <span style={{ fontSize: '0.62rem', fontWeight: 900, padding: '2px 5px', borderRadius: 4, border: '1px solid #d1d5db', color: '#1d4ed8' }}>VISA</span>
                        <span style={{ fontSize: '0.62rem', fontWeight: 900, padding: '2px 5px', borderRadius: 4, background: '#111216', color: '#f59e0b' }}>MC</span>
                        <span style={{ fontSize: '0.62rem', fontWeight: 900, padding: '2px 5px', borderRadius: 4, background: '#0284c7', color: '#fff' }}>AMEX</span>
                      </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)' }}>
                      <input
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(e.target.value)}
                        placeholder="MM / YY"
                        required
                        style={{ border: 'none', borderRight: '1px solid #e5e7eb', padding: '10px 12px', outline: 'none', fontSize: '15px', minWidth: 0 }}
                      />
                      <input
                        value={cardCvc}
                        onChange={(e) => setCardCvc(e.target.value)}
                        placeholder="CVC"
                        inputMode="numeric"
                        maxLength={4}
                        required
                        style={{ border: 'none', padding: '10px 12px', outline: 'none', fontSize: '15px', minWidth: 0 }}
                      />
                    </div>
                  </div>

                  <div className="wn-field">
                    <label>Billing address · Country or region</label>
                    <select value={cardCountry} onChange={(e) => setCardCountry(e.target.value)}>
                      <option value="India">India</option>
                      <option value="United States">United States</option>
                      <option value="United Kingdom">United Kingdom</option>
                      <option value="Canada">Canada</option>
                    </select>
                  </div>

                  <div style={{ fontSize: '0.74rem', color: '#6b7280', lineHeight: 1.4 }}>
                    Only a masked display label is stored locally in test mode—raw card numbers and CVCs are never stored on SHOPON servers. Live payments verify via Razorpay.
                  </div>

                  <button
                    type="submit"
                    className="wn-btn wn-btn-brand"
                    style={{ height: 48, width: '100%', fontSize: '0.92rem', borderRadius: 12 }}
                  >
                    <Lock size={15} /> Save payment method
                  </button>
                </form>
              )}

              {paySheet === 'paypal' && (
                <form onSubmit={submitPaypal} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 900, color: '#4b5563' }}>Select Payment Method</h3>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '12px 14px',
                      borderRadius: 12,
                      border: '1.5px solid #e5e7eb',
                      background: '#f8fafc',
                    }}
                  >
                    <span
                      style={{
                        width: 44,
                        height: 28,
                        borderRadius: 6,
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        display: 'grid',
                        placeItems: 'center',
                        fontWeight: 900,
                        fontStyle: 'italic',
                        color: '#003087',
                      }}
                    >
                      P
                    </span>
                    <strong style={{ fontSize: '0.95rem' }}>PayPal</strong>
                  </div>
                  <div className="wn-field">
                    <label>PayPal Account Email</label>
                    <input
                      type="email"
                      value={paypalEmail}
                      onChange={(e) => setPaypalEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="wn-btn wn-btn-brand"
                    style={{ height: 46, width: '100%', borderRadius: 12 }}
                  >
                    Link PayPal (Test Mode)
                  </button>
                </form>
              )}

              {paySheet === 'gpay' && (
                <form onSubmit={submitGpay} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 900, color: '#111216' }}>Google Pay / UPI</h3>
                  <div className="wn-field">
                    <label>UPI ID (GPay / PhonePe / BHIM)</label>
                    <input
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder={`${currentUser.username}@okaxis`}
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="wn-btn wn-btn-brand"
                    style={{ height: 46, width: '100%', borderRadius: 12 }}
                  >
                    Save Google Pay / UPI
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (subView === 'addresses') {
    return (
      <div className="mobile-feed-body">
        <SubHeader title="Shipping Addresses" onBack={() => setSubView(null)} />
        {addresses.map((a) => (
          <div
            key={a.id}
            className="wn-card-light"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderColor: a.isDefault ? '#ff245b' : 'var(--border-light)',
            }}
          >
            <div style={{ fontSize: '0.8rem' }}>
              <strong>{a.label}</strong> {a.isDefault && <span className="tag-pill sold">DEFAULT</span>}
              <div>{a.fullName}{a.phone ? ` · ${a.phone}` : ''}</div>
              <div style={{ color: 'var(--muted-light)' }}>
                {a.line1}, {a.city} {a.state} {a.postalCode}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {!a.isDefault && (
                <button
                  type="button"
                  className="wn-btn"
                  style={{ fontSize: '0.7rem', padding: '5px 8px' }}
                  onClick={async () => {
                    await api.setDefaultAddress(a.id);
                    await onRefreshAddresses();
                  }}
                >
                  Set Default
                </button>
              )}
              <button
                type="button"
                className="wn-btn"
                style={{ padding: '5px 7px', color: '#e11d48' }}
                aria-label="Delete address"
                onClick={async () => {
                  await api.deleteAddress(a.id);
                  await onRefreshAddresses();
                }}
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}

        <div className="wn-card-light">
          <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>Add Address</div>
          <form onSubmit={handleAddAddress} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8 }}>
              <div className="wn-field">
                <label>Label</label>
                <input value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} placeholder="Home" />
              </div>
              <div className="wn-field">
                <label>Full Name</label>
                <input value={addrName} onChange={(e) => setAddrName(e.target.value)} placeholder="Full Name" required />
              </div>
            </div>
            <div className="wn-field">
              <label>Phone</label>
              <input value={addrPhone} onChange={(e) => setAddrPhone(e.target.value)} placeholder="+91 / +1 phone number" />
            </div>
            <div className="wn-field">
              <label>Address</label>
              <input value={addrLine1} onChange={(e) => setAddrLine1(e.target.value)} placeholder="Street & Apt" required />
            </div>
            <div className="wn-field">
              <label>City</label>
              <input value={addrCity} onChange={(e) => setAddrCity(e.target.value)} placeholder="City" required />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8 }}>
              <div className="wn-field">
                <label>State</label>
                <input value={addrState} onChange={(e) => setAddrState(e.target.value)} placeholder="State" />
              </div>
              <div className="wn-field">
                <label>Postal Code</label>
                <input value={addrPostal} onChange={(e) => setAddrPostal(e.target.value)} placeholder="Postal Code" required />
              </div>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', fontWeight: 600, marginTop: 2 }}>
              <input type="checkbox" checked={addrDefault} onChange={(e) => setAddrDefault(e.target.checked)} />
              Default Shipping
            </label>
            {profileErr && <div style={{ color: '#e11d48', fontSize: '0.78rem' }}>{profileErr}</div>}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8, marginTop: 4 }}>
              <button type="button" className="wn-btn" style={{ height: 42, background: '#ebebef', borderColor: 'transparent' }} onClick={() => setSubView(null)}>
                Cancel
              </button>
              <button type="submit" className="wn-btn wn-btn-brand" style={{ height: 42 }} disabled={addrBusy}>
                {addrBusy ? 'Saving...' : '+ Add Address'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (subView === 'notifications-settings') {
    const items = [
      { key: 'notifAuctions', title: 'Auctions', sub: 'Updates on live auctions you bid in' },
      { key: 'notifFollowed', title: 'Followed Sellers', sub: 'When sellers you follow go live' },
      { key: 'notifPurchases', title: 'Purchases & Shipping', sub: 'Order confirmations and courier tracking' },
      { key: 'notifShows', title: 'Show Reminders', sub: 'Alerts before scheduled SHOPON live shows start' },
      { key: 'notifOrders', title: 'Seller Orders', sub: 'Updates on offers and orders you receive' },
    ];
    return (
      <div className="mobile-feed-body">
        <SubHeader title="Notification Settings" onBack={() => setSubView(null)} />
        <button
          type="button"
          className="wn-card-light"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, cursor: 'pointer', textAlign: 'left' }}
          onClick={() => navigate('/notifications')}
        >
          <span className="wn-account-icon-circle" style={{ background: '#fff1f5', color: '#ff245b' }}>
            <Bell size={18} />
          </span>
          <div style={{ flex: 1 }}>
            <strong style={{ fontSize: '0.88rem', display: 'block' }}>Open Messages &amp; Alerts Inbox</strong>
            <span style={{ fontSize: '0.74rem', color: 'var(--muted-light)' }}>View live notifications and direct messages</span>
          </div>
          <ChevronRight size={17} color="#9ca3af" />
        </button>

        <div className="wn-card-light" style={{ padding: 0, overflow: 'hidden', gap: 0 }}>
          {items.map((it) => {
            const on = Boolean(prefs[it.key]);
            return (
              <div key={it.key} className="wn-account-row" style={{ cursor: 'default' }}>
                <div className="wn-account-row-text">
                  <strong>{it.title}</strong>
                  <span>{it.sub}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  className={`wn-switch ${on ? 'on' : ''}`}
                  onClick={() => updatePref(it.key, !on)}
                >
                  <span className="wn-switch-knob" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (subView === 'account-controls') {
    return (
      <div className="mobile-feed-body">
        <SubHeader title="Account Controls" onBack={() => setSubView(null)} />
        <div style={{ display: 'flex', gap: 16, borderBottom: '1px solid var(--border-light)', paddingBottom: 6 }}>
          {(['watch', 'spend', 'settings'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setControlTab(t)}
              style={{
                border: 'none',
                background: 'transparent',
                fontWeight: 800,
                fontSize: '0.84rem',
                color: controlTab === t ? '#ff245b' : 'var(--muted-light)',
                borderBottom: controlTab === t ? '2.5px solid #ff245b' : '2.5px solid transparent',
                paddingBottom: 6,
                cursor: 'pointer',
              }}
            >
              {t === 'watch' ? 'Watch Time' : t === 'spend' ? 'Spend Controls' : 'Settings'}
            </button>
          ))}
        </div>
        {controlTab === 'watch' && (
          <div className="wn-card-light">
            <div style={{ fontSize: '0.76rem', color: 'var(--muted-light)', fontWeight: 700 }}>Active Session Controls</div>
            <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#111216' }}>Live Bidding Ready</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--muted-light)' }}>
              Set healthy shopping reminders and monitor your live stream time in SHOPON.
            </div>
          </div>
        )}
        {controlTab === 'spend' && (
          <div className="wn-card-light">
            <div style={{ fontWeight: 800 }}>Wallet &amp; Bid Safeguards</div>
            <div style={{ fontSize: '0.82rem', color: 'var(--muted-light)' }}>
              Available Wallet Credit: <strong>{formatMoney(currentUser.balanceCents)}</strong>. Bids are validated on the backend before confirmation.
            </div>
            <button type="button" className="wn-btn wn-btn-brand" onClick={() => navigate('/orders')}>
              View Purchase History
            </button>
          </div>
        )}
        {controlTab === 'settings' && (
          <div className="wn-card-light">
            <div style={{ fontWeight: 800 }}>Session &amp; App Info</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--muted-light)' }}>
              Account Role: <strong>{currentUser.role.toUpperCase()}</strong> · Verified Marketplace Access
            </div>
          </div>
        )}
      </div>
    );
  }

  if (subView === 'change-email') {
    return (
      <div className="mobile-feed-body">
        <SubHeader title="Email & Account Info" onBack={() => setSubView(null)} />
        <div className="wn-card-light">
          <div style={{ fontSize: '0.78rem', color: 'var(--muted-light)' }}>Primary Email</div>
          <div style={{ fontWeight: 900, fontSize: '1rem' }}>{currentUser.email}</div>
          <div style={{ fontSize: '0.78rem', color: 'var(--muted-light)', marginTop: 4 }}>
            Your email is used for login, order receipts, and password recovery. Update your display name or bio from Edit Profile.
          </div>
          <button type="button" className="wn-btn wn-btn-brand" onClick={() => setSubView('profile')}>
            Go to Edit Profile
          </button>
        </div>
      </div>
    );
  }

  if (subView === 'change-password') {
    const requestCode = async () => {
      try {
        const res = await api.forgotPassword(currentUser.email);
        setResetCodeSent(true);
        setPassMsg(res.sandboxResetCode ? `Verification code generated (Dev mode): ${res.sandboxResetCode}` : res.message);
      } catch (err) {
        setPassMsg(err instanceof Error ? err.message : 'Could not send reset code');
      }
    };
    const submitReset = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const res = await api.resetPassword(currentUser.email, resetCode, newPass);
        setPassMsg(res.message);
        setResetCode('');
        setNewPass('');
      } catch (err) {
        setPassMsg(err instanceof Error ? err.message : 'Reset failed');
      }
    };
    return (
      <div className="mobile-feed-body">
        <SubHeader title="Change Password" onBack={() => setSubView(null)} />
        <div className="wn-card-light">
          <div style={{ fontSize: '0.82rem', color: 'var(--muted-light)' }}>
            Account: <strong>{currentUser.email}</strong>
          </div>
          {!resetCodeSent ? (
            <button type="button" className="wn-btn wn-btn-brand" onClick={requestCode}>
              Send Password Reset Code
            </button>
          ) : (
            <form onSubmit={submitReset} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="wn-field">
                <label>Verification Code</label>
                <input value={resetCode} onChange={(e) => setResetCode(e.target.value)} required />
              </div>
              <div className="wn-field">
                <label>New Password (min 6)</label>
                <input type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} minLength={6} required />
              </div>
              <button type="submit" className="wn-btn wn-btn-brand">Update Password</button>
            </form>
          )}
          {passMsg && <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#059669' }}>{passMsg}</div>}
        </div>
      </div>
    );
  }

  if (subView === 'passkey') {
    return (
      <div className="mobile-feed-body">
        <SubHeader title="Security & Server" onBack={() => setSubView(null)} />
        <div className="wn-card-light">
          <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShieldCheck size={16} color="#16c784" /> Token Session Protected
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--muted-light)' }}>
            Passwords are salted &amp; scrypt-hashed on the backend, and authenticated requests use signed HMAC tokens.
          </div>
        </div>
        <details className="wn-card-light" style={{ padding: '12px 14px' }}>
          <summary style={{ fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Server size={14} /> Advanced: Server Connection ({apiUrl || 'Same Origin'})
          </summary>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                placeholder="http://192.168.1.7:4000 or Render URL"
                style={{ flex: 1, minWidth: 0, background: 'var(--surface-light)', border: '1px solid var(--border-light)', borderRadius: 10, padding: '7px 10px', fontSize: '0.78rem' }}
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
              <button type="button" className="wn-btn" style={{ fontSize: '0.72rem' }} onClick={() => { setCustomApiBaseUrl('https://whatnot-live-backend.onrender.com'); window.location.reload(); }}>
                Use Render Cloud
              </button>
              <button type="button" className="wn-btn" style={{ fontSize: '0.72rem' }} onClick={() => { setCustomApiBaseUrl(''); window.location.reload(); }}>
                Reset Default
              </button>
            </div>
          </div>
        </details>
      </div>
    );
  }

  if (subView === 'preferences') {
    const toggles = [
      { key: 'sensitiveContent', title: 'Show Sensitive Content', sub: 'Opt-in to view mature collectible listings' },
      { key: 'syncContacts', title: 'Sync Contacts', sub: 'Discover friends and trusted sellers on SHOPON' },
      { key: 'auctionHaptics', title: 'Auction Start Haptics', sub: 'Subtle vibration when a live auction starts' },
      { key: 'communityBoost', title: 'Community Boost Rewards', sub: 'Track contributions toward buyer rewards' },
    ];
    return (
      <div className="mobile-feed-body">
        <SubHeader title="Preferences" onBack={() => setSubView(null)} />
        <div className="wn-card-light">
          <div className="wn-field">
            <label>Country of Residence</label>
            <select value={String(prefs.country || 'India')} onChange={(e) => updatePref('country', e.target.value)}>
              <option value="India">India</option>
              <option value="United States">United States</option>
              <option value="United Kingdom">United Kingdom</option>
              <option value="Canada">Canada</option>
            </select>
          </div>
        </div>
        <div className="wn-card-light" style={{ padding: 0, overflow: 'hidden', gap: 0 }}>
          {toggles.map((t) => {
            const on = Boolean(prefs[t.key]);
            return (
              <div key={t.key} className="wn-account-row" style={{ cursor: 'default' }}>
                <div className="wn-account-row-text">
                  <strong>{t.title}</strong>
                  <span>{t.sub}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  className={`wn-switch ${on ? 'on' : ''}`}
                  onClick={() => updatePref(t.key, !on)}
                >
                  <span className="wn-switch-knob" />
                </button>
              </div>
            );
          })}
        </div>
        <div className="wn-card-light">
          <button
            type="button"
            className="wn-btn wn-btn-danger"
            onClick={onLogout}
            style={{ justifyContent: 'center' }}
          >
            Sign Out on This Device
          </button>
        </div>
      </div>
    );
  }

  if (subView === 'contact' || subView === 'order-issues') {
    return (
      <div className="mobile-feed-body">
        <SubHeader title={subView === 'order-issues' ? 'Order Issues' : 'Contact Us'} onBack={() => setSubView(subView === 'order-issues' ? 'contact' : null)} />
        {subView === 'contact' ? (
          <div className="wn-card-light" style={{ padding: 0, overflow: 'hidden', gap: 0 }}>
            <button type="button" className="wn-account-row" onClick={() => setSubView('order-issues')}>
              <span className="wn-account-icon-circle"><ShoppingBag size={18} /></span>
              <div className="wn-account-row-text"><strong>Order Issues</strong><span>Cancellations, tracking &amp; refunds</span></div>
              <ChevronRight size={17} color="#9ca3af" />
            </button>
            <button type="button" className="wn-account-row" onClick={() => setSubView('reports')}>
              <span className="wn-account-icon-circle"><AlertTriangle size={18} /></span>
              <div className="wn-account-row-text"><strong>Account &amp; Safety Reports</strong><span>Report listing, user, or payment issues</span></div>
              <ChevronRight size={17} color="#9ca3af" />
            </button>
            <button type="button" className="wn-account-row" style={{ borderBottom: 'none' }} onClick={() => setSubView('faq')}>
              <span className="wn-account-icon-circle"><HelpCircle size={18} /></span>
              <div className="wn-account-row-text"><strong>General Help &amp; FAQs</strong><span>Bidding, shipping &amp; live shows</span></div>
              <ChevronRight size={17} color="#9ca3af" />
            </button>
          </div>
        ) : (
          <div className="wn-card-light">
            <div style={{ fontWeight: 800 }}>For order issues, submit requests directly from your order details.</div>
            <button type="button" className="wn-btn wn-btn-brand" onClick={() => navigate('/orders')}>
              <Package size={15} /> Open My Purchases
            </button>
          </div>
        )}
      </div>
    );
  }

  if (subView === 'reports') {
    const sendReport = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!reportReason.trim()) return;
      await api.createReport({ targetType: 'user', targetId: reportTarget, reason: reportReason.trim() });
      setReportSent(true);
      setReportReason('');
    };
    return (
      <div className="mobile-feed-body">
        <SubHeader title="User Reports" onBack={() => setSubView(null)} />
        <div className="wn-card-light">
          <div style={{ fontWeight: 800 }}>Submit a Moderation / Support Report</div>
          <form onSubmit={sendReport} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="wn-field">
              <label>Topic / Reference ID</label>
              <input value={reportTarget} onChange={(e) => setReportTarget(e.target.value)} />
            </div>
            <div className="wn-field">
              <label>Details</label>
              <textarea rows={3} value={reportReason} onChange={(e) => setReportReason(e.target.value)} placeholder="Describe the issue clearly..." required />
            </div>
            <button type="submit" className="wn-btn wn-btn-brand">Submit Report</button>
            {reportSent && <div className="tag-pill sold">Report logged with SHOPON Trust &amp; Safety.</div>}
          </form>
        </div>
      </div>
    );
  }

  if (subView === 'referrals') {
    return (
      <div className="mobile-feed-body">
        <SubHeader title="Referrals & Wallet" onBack={() => setSubView(null)} />
        <div className="wn-card-light" style={{ textAlign: 'center', padding: 20 }}>
          <img src="/shopon-icon-192.png" alt="SHOPON" style={{ width: 54, height: 54, borderRadius: 14, margin: '0 auto' }} />
          <div style={{ fontWeight: 900, fontSize: '1.1rem' }}>SHOPON Wallet &amp; Rewards</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#ff245b' }}>{formatMoney(currentUser.balanceCents)}</div>
          <button type="button" className="wn-btn wn-btn-brand" onClick={() => void onTopUp()}>
            <PlusCircle size={15} /> Add $500 Wallet Credit
          </button>
        </div>
      </div>
    );
  }

  if (subView === 'faq') {
    const faqs = [
      {
        q: 'How do I unlock my seller access?',
        a: 'Register with an account role of Seller (or request seller upgrade via Trust & Safety / Admin), then open the Sell (+) tab to configure your store and list inventory.',
      },
      {
        q: 'Can I have a second selling account?',
        a: 'Keep one verified SHOPON seller account per store identity so Trust & Safety verification, payouts, and buyer reviews remain unified.',
      },
      {
        q: 'When can I schedule a show?',
        a: 'Sellers can create and schedule a live show anytime from Seller Studio -> Shows, queue auction or Buy-It-Now items, and go live immediately or on schedule.',
      },
      {
        q: 'How and when do I get paid?',
        a: 'After buyers pay via Razorpay or SHOPON Wallet and shipments move through fulfilment, net payouts (after SHOPON 8% platform fee) credit to your Seller Studio earnings ledger.',
      },
      {
        q: 'Do I need to show my face on camera?',
        a: 'No—you can switch to your rear camera in Seller Studio / Live Room to point directly at cards, sneakers, or products during demonstrations and auctions.',
      },
      {
        q: "Can I sell if I'm under 18?",
        a: 'No. Sellers and live-auction hosts on SHOPON must meet legal age of majority (18+) to receive payouts and ship orders.',
      },
      {
        q: 'How does shipping work?',
        a: 'Once an order is placed, sellers enter Seller Studio -> Orders to book a courier shipment via Shiprocket or enter a real tracking number and mark dispatch progress.',
      },
      {
        q: 'What are the fees?',
        a: 'SHOPON applies a transparent 8% marketplace fee on completed sales (configurable in Admin platform settings), plus buyer flat shipping shown clearly at checkout.',
      },
      {
        q: 'What can I sell?',
        a: 'Trading cards, sneakers, streetwear, electronics, watches, gaming gear, vinyl collectibles, and vintage fashion compliant with SHOPON Marketplace Guidelines.',
      },
      {
        q: 'What is your tax policy?',
        a: 'Applicable GST / local sales taxes and reseller tax-exemption certificates are handled during order settlement and support review.',
      },
    ];

    return (
      <div className="mobile-feed-body" style={{ paddingTop: 10 }}>
        <div
          style={{
            background: '#ffffff',
            borderRadius: 18,
            border: '1px solid var(--border-light)',
            padding: '12px 16px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ width: 28 }} />
            <span style={{ width: 38, height: 4, borderRadius: 999, background: '#e5e7eb' }} />
            <button
              type="button"
              onClick={() => setSubView(null)}
              aria-label="Close FAQ"
              style={{ border: 'none', background: 'transparent', padding: 4, cursor: 'pointer', display: 'grid', placeItems: 'center' }}
            >
              <X size={20} color="#111216" />
            </button>
          </div>

          <h2 style={{ margin: '0 0 10px', fontSize: '1.3rem', fontWeight: 900, color: '#111216' }}>
            Frequently Asked Questions
          </h2>

          {faqs.map((item, idx) => {
            const expanded = openFaqIdx === idx;
            return (
              <div key={item.q} style={{ borderBottom: idx < faqs.length - 1 ? '1px solid #e5e7eb' : 'none' }}>
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(expanded ? null : idx)}
                  aria-expanded={expanded}
                  style={{
                    width: '100%',
                    border: 'none',
                    background: 'transparent',
                    padding: '14px 0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    textAlign: 'left',
                    cursor: 'pointer',
                    color: '#111216',
                    fontWeight: 700,
                    fontSize: '0.9rem',
                  }}
                >
                  <span>{item.q}</span>
                  {expanded ? <ChevronUp size={18} color="#ff245b" /> : <ChevronDown size={18} color="#4b5563" />}
                </button>
                {expanded && (
                  <div style={{ paddingBottom: 14, fontSize: '0.82rem', color: '#4b5563', lineHeight: 1.5 }}>
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Legal / Tax info screens
  const legalContent: Record<string, { title: string; body: string[] }> = {
    tax: {
      title: 'Sales Tax Exemption',
      body: [
        'Eligible resellers can register tax-exemption certificates via SHOPON support before winning wholesale inventory lots.',
        'Standard GST / sales taxes are computed at checkout where applicable.',
      ],
    },
    privacy: {
      title: 'SHOPON Privacy Policy',
      body: [
        'We store only account profile, shipping addresses, and order records required to fulfil purchases and protect buyers/sellers.',
        'Live video runs peer-encrypted via LiveKit tokens; card details are never stored on SHOPON servers.',
      ],
    },
    terms: {
      title: 'Terms & Conditions',
      body: [
        'All bids placed in live SHOPON auctions are binding upon winning when the countdown reaches 00:00.',
        'Sellers agree to dispatch sold items within their stated handling SLA with genuine courier tracking.',
      ],
    },
  };
  const doc = legalContent[subView] || legalContent.terms;
  return (
    <div className="mobile-feed-body">
      <SubHeader title={doc.title} onBack={() => setSubView(null)} />
      <div className="wn-card-light" style={{ gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <img src="/shopon-icon-192.png" alt="SHOPON" style={{ width: 28, height: 28, borderRadius: 8 }} />
          <strong>SHOPON Marketplace Guidelines</strong>
        </div>
        {doc.body.map((p, idx) => (
          <p key={idx} style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.5, color: '#374151' }}>
            {p}
          </p>
        ))}
      </div>
    </div>
  );
};
