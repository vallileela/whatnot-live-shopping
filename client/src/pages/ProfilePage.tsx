import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  ChevronRight,
  CreditCard,
  Crown,
  FileText,
  HelpCircle,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MapPin,
  MessageSquare,
  Receipt,
  Settings,
  Shield,
  ShieldCheck,
  Store,
  UserCog,
  Users,
} from 'lucide-react';
import { api, formatMoney } from '../lib/api';
import { useBackOverlay } from '../lib/backNav';
import { AccountSubView, AccountSubViews } from '../components/AccountSubViews';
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
  const navigate = useNavigate();
  const [subView, setSubView] = useState<AccountSubView | null>(null);
  const [wishlist, setWishlist] = useState<Product[]>([]);
  const [addresses, setAddresses] = useState<ShippingAddress[]>([]);

  useBackOverlay(subView !== null, () => setSubView(null));

  const loadData = useCallback(async () => {
    if (!currentUser) {
      setWishlist([]);
      setAddresses([]);
      return;
    }
    const [w, a] = await Promise.all([
      api.getWishlist().catch(() => [] as Product[]),
      api.getAddresses().catch(() => [] as ShippingAddress[]),
    ]);
    setWishlist(w);
    setAddresses(a);
  }, [currentUser]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!currentUser) {
    return null;
  }

  if (subView) {
    return (
      <AccountSubViews
        subView={subView}
        setSubView={setSubView}
        currentUser={currentUser}
        wishlist={wishlist}
        addresses={addresses}
        onRefreshAddresses={async () => {
          setAddresses(await api.getAddresses());
        }}
        onTopUp={onTopUp}
        onUserUpdated={onUserUpdated}
        onLogout={onLogout}
      />
    );
  }

  return (
    <div className="mobile-feed-body" style={{ gap: 14 }}>
      {/* Top Whatnot-style Profile Header with SHOPON Branding */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, paddingTop: 2 }}>
        <span
          className="avatar-circle"
          style={{
            width: 58,
            height: 58,
            fontSize: '1.45rem',
            background: currentUser.avatarColor || 'var(--brand-gradient)',
            border: '2.5px solid #ffe600',
            boxShadow: '0 6px 16px rgba(255, 36, 91, 0.22)',
          }}
        >
          {currentUser.username[0].toUpperCase()}
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontWeight: 900, fontSize: '1.22rem', color: '#111216', lineHeight: 1.15 }}>
            {currentUser.displayName}
          </div>
          <div style={{ fontSize: '0.76rem', color: '#6b7280', marginTop: 2 }}>
            @{currentUser.username} · {currentUser.role.toUpperCase()}
          </div>
          <button
            type="button"
            onClick={() => setSubView('profile')}
            style={{
              marginTop: 7,
              background: '#141418',
              color: '#ffffff',
              border: 'none',
              borderRadius: 999,
              padding: '6px 14px',
              fontSize: '0.75rem',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            View Profile
          </button>
        </div>
      </div>

      {/* Become a Seller / SHOPON Promo Banner */}
      <div
        style={{
          background: 'linear-gradient(135deg, #fff5f7 0%, #fffbeb 100%)',
          border: '1px solid #fecdd3',
          borderRadius: 16,
          padding: '12px 14px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <img
            src="/shopon-icon-192.png"
            alt="SHOPON"
            style={{ width: 34, height: 34, borderRadius: 10, border: '1.5px solid #ffe600' }}
          />
          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#111216', lineHeight: 1.3 }}>
            Sell live on <strong style={{ color: '#ff245b' }}>SHOPON</strong> with low 8% fees &amp; instant auctions.
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8 }}>
          <button
            type="button"
            className="wn-btn"
            style={{ height: 38, background: '#ebebef', borderColor: 'transparent', fontWeight: 800 }}
            onClick={() => setSubView('faq')}
          >
            FAQ
          </button>
          <button
            type="button"
            className="wn-btn wn-btn-yellow"
            style={{ height: 38, fontWeight: 800, borderColor: '#111216' }}
            onClick={() => navigate(currentUser.role === 'seller' || currentUser.role === 'admin' ? '/studio' : '/browse')}
          >
            Get Started
          </button>
        </div>
      </div>

      {/* Account Section */}
      <div style={{ fontWeight: 900, fontSize: '1.05rem', color: '#111216', marginTop: 2 }}>Account</div>

      {/* 2-Column Highlight Tiles */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 10 }}>
        <button
          type="button"
          className="wn-card-light"
          style={{ padding: '12px 13px', alignItems: 'flex-start', textAlign: 'left', gap: 6, cursor: 'pointer', background: '#f8f9fb' }}
          onClick={() => setSubView('referrals')}
        >
          <Users size={20} color="#111216" />
          <div style={{ fontWeight: 800, fontSize: '0.82rem', color: '#111216' }}>Referrals &amp; Credit</div>
          <div style={{ fontSize: '0.74rem', color: '#4b5563' }}>
            Wallet: <strong style={{ color: '#059669' }}>{formatMoney(currentUser.balanceCents)}</strong>
          </div>
        </button>

        <button
          type="button"
          className="wn-card-light"
          style={{ padding: '12px 13px', alignItems: 'flex-start', textAlign: 'left', gap: 6, cursor: 'pointer', background: '#f8f9fb' }}
          onClick={() => navigate('/orders')}
        >
          <Crown size={20} color="#ff245b" />
          <div style={{ fontWeight: 800, fontSize: '0.82rem', color: '#111216' }}>Orders &amp; Rewards</div>
          <div style={{ fontSize: '0.74rem', color: '#4b5563' }}>
            Purchases · {wishlist.length} saved
          </div>
        </button>
      </div>

      {/* Account Menu Rows */}
      <div className="wn-card-light" style={{ padding: 0, overflow: 'hidden', gap: 0 }}>
        {(currentUser.role === 'seller' || currentUser.role === 'admin') && (
          <button type="button" className="wn-account-row" onClick={() => navigate('/studio')}>
            <span className="wn-account-icon-circle" style={{ background: '#fff1f5', color: '#ff245b' }}>
              <Store size={18} />
            </span>
            <div className="wn-account-row-text">
              <strong>Seller Studio</strong>
              <span>Manage shows, live auctions, inventory &amp; shipping</span>
            </div>
            <ChevronRight size={17} color="#9ca3af" />
          </button>
        )}

        {currentUser.role === 'admin' && (
          <button type="button" className="wn-account-row" onClick={() => navigate('/admin')}>
            <span className="wn-account-icon-circle" style={{ background: '#fef3c7', color: '#111216' }}>
              <Shield size={18} />
            </span>
            <div className="wn-account-row-text">
              <strong>Admin Console</strong>
              <span>Platform moderation, stats &amp; verification</span>
            </div>
            <ChevronRight size={17} color="#9ca3af" />
          </button>
        )}

        <button type="button" className="wn-account-row" onClick={() => setSubView('account-health')}>
          <span className="wn-account-icon-circle"><ShieldCheck size={18} /></span>
          <div className="wn-account-row-text"><strong>Account Health</strong></div>
          <ChevronRight size={17} color="#9ca3af" />
        </button>

        <button type="button" className="wn-account-row" onClick={() => setSubView('payments-shipping')}>
          <span className="wn-account-icon-circle"><CreditCard size={18} /></span>
          <div className="wn-account-row-text"><strong>Payments &amp; Shipping</strong></div>
          <ChevronRight size={17} color="#9ca3af" />
        </button>

        <button type="button" className="wn-account-row" onClick={() => setSubView('addresses')}>
          <span className="wn-account-icon-circle"><MapPin size={18} /></span>
          <div className="wn-account-row-text">
            <strong>Addresses</strong>
            {addresses.length > 0 && <span>{addresses[0].line1}, {addresses[0].city}</span>}
          </div>
          <ChevronRight size={17} color="#9ca3af" />
        </button>

        <button type="button" className="wn-account-row" onClick={() => setSubView('notifications-settings')}>
          <span className="wn-account-icon-circle"><Bell size={18} /></span>
          <div className="wn-account-row-text"><strong>Notifications</strong></div>
          <ChevronRight size={17} color="#9ca3af" />
        </button>

        <button type="button" className="wn-account-row" onClick={() => setSubView('account-controls')}>
          <span className="wn-account-icon-circle"><UserCog size={18} /></span>
          <div className="wn-account-row-text"><strong>Account Controls</strong></div>
          <ChevronRight size={17} color="#9ca3af" />
        </button>

        <button type="button" className="wn-account-row" onClick={() => setSubView('change-email')}>
          <span className="wn-account-icon-circle"><Mail size={18} /></span>
          <div className="wn-account-row-text">
            <strong>Change email</strong>
            <span>{currentUser.email}</span>
          </div>
          <ChevronRight size={17} color="#9ca3af" />
        </button>

        <button type="button" className="wn-account-row" onClick={() => setSubView('change-password')}>
          <span className="wn-account-icon-circle"><Lock size={18} /></span>
          <div className="wn-account-row-text"><strong>Change password</strong></div>
          <ChevronRight size={17} color="#9ca3af" />
        </button>

        <button type="button" className="wn-account-row" onClick={() => setSubView('passkey')}>
          <span className="wn-account-icon-circle"><KeyRound size={18} /></span>
          <div className="wn-account-row-text"><strong>Passkey &amp; Security</strong></div>
          <ChevronRight size={17} color="#9ca3af" />
        </button>

        <button type="button" className="wn-account-row" style={{ borderBottom: 'none' }} onClick={() => setSubView('preferences')}>
          <span className="wn-account-icon-circle"><Settings size={18} /></span>
          <div className="wn-account-row-text"><strong>Preferences</strong></div>
          <ChevronRight size={17} color="#9ca3af" />
        </button>
      </div>

      {/* Help & Legal Section */}
      <div style={{ fontWeight: 900, fontSize: '1.05rem', color: '#111216', marginTop: 4 }}>Help &amp; Legal</div>

      <div className="wn-card-light" style={{ padding: 0, overflow: 'hidden', gap: 0 }}>
        <button type="button" className="wn-account-row" onClick={() => setSubView('contact')}>
          <span className="wn-account-icon-circle"><MessageSquare size={18} /></span>
          <div className="wn-account-row-text"><strong>Contact Us</strong></div>
          <ChevronRight size={17} color="#9ca3af" />
        </button>

        <button type="button" className="wn-account-row" onClick={() => setSubView('reports')}>
          <span className="wn-account-icon-circle"><AlertTriangle size={18} /></span>
          <div className="wn-account-row-text"><strong>User Reports</strong></div>
          <ChevronRight size={17} color="#9ca3af" />
        </button>

        <button type="button" className="wn-account-row" onClick={() => setSubView('tax')}>
          <span className="wn-account-icon-circle"><Receipt size={18} /></span>
          <div className="wn-account-row-text"><strong>Sales Tax Exemption</strong></div>
          <ChevronRight size={17} color="#9ca3af" />
        </button>

        <button type="button" className="wn-account-row" onClick={() => setSubView('privacy')}>
          <span className="wn-account-icon-circle"><FileText size={18} /></span>
          <div className="wn-account-row-text"><strong>Privacy Policy</strong></div>
          <ChevronRight size={17} color="#9ca3af" />
        </button>

        <button type="button" className="wn-account-row" onClick={() => setSubView('terms')}>
          <span className="wn-account-icon-circle"><FileText size={18} /></span>
          <div className="wn-account-row-text"><strong>Terms &amp; Conditions</strong></div>
          <ChevronRight size={17} color="#9ca3af" />
        </button>

        <button type="button" className="wn-account-row" style={{ borderBottom: 'none' }} onClick={() => setSubView('faq')}>
          <span className="wn-account-icon-circle"><HelpCircle size={18} /></span>
          <div className="wn-account-row-text"><strong>FAQ&apos;s</strong></div>
          <ChevronRight size={17} color="#9ca3af" />
        </button>
      </div>

      {/* Sign Out Pill CTA */}
      <button
        type="button"
        aria-label="Log Out"
        onClick={onLogout}
        style={{
          width: '100%',
          height: 48,
          borderRadius: 999,
          border: 'none',
          background: '#141418',
          color: '#ffffff',
          fontWeight: 800,
          fontSize: '0.94rem',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          cursor: 'pointer',
          boxShadow: '0 8px 20px rgba(20, 20, 24, 0.16)',
        }}
      >
        <LogOut size={16} color="#ff245b" /> Sign out
      </button>
    </div>
  );
};
