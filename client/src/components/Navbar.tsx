import React, { useEffect, useRef, useState } from 'react';
import { Bell, LogOut, Package, Search, Shield, ShoppingBag, Store, User as UserIcon, Wallet } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { formatMoney } from '../lib/api';
import { User } from '../types';
import { useBackOverlay } from '../lib/backNav';

interface NavbarProps {
  currentUser: User | null;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onLogout: () => void;
  cartCount: number;
  unreadNotifications: number;
  onOpenCart: () => void;
  onOpenNotifications: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  searchQuery,
  onSearchChange,
  onLogout,
  cartCount: _cartCount,
  unreadNotifications,
  onOpenCart: _onOpenCart,
  onOpenNotifications,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useBackOverlay(menuOpen, () => setMenuOpen(false));

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDownOutside = (event: PointerEvent | MouseEvent) => {
      const target = event.target as Node | null;
      if (menuRef.current && target && !menuRef.current.contains(target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDownOutside, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDownOutside, true);
    };
  }, [menuOpen]);

  return (
    <header className="wn-header" style={{ paddingBottom: 10 }}>
      <div className="wn-header-top" style={{ gap: 8 }}>
        <div
          className="wn-search-bar"
          style={{
            flex: 1,
            minWidth: 0,
            padding: '9px 13px',
            border: '1.5px solid #e5e7eb',
            background: '#f5f6f8',
          }}
        >
          <Search size={16} color="#ff245b" style={{ flexShrink: 0 }} />
          <input
            type="text"
            placeholder="Search SHOPON"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Search SHOPON"
            style={{ minWidth: 0, width: '100%', fontSize: '0.9rem' }}
          />
        </div>

        {currentUser ? (
          <div ref={menuRef} style={{ position: 'relative', flexShrink: 0 }}>
            <button
              type="button"
              className="wn-btn"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Account menu"
              aria-expanded={menuOpen}
              style={{
                padding: '6px',
                border: 'none',
                background: 'transparent',
                position: 'relative',
                flexShrink: 0,
              }}
            >
              <Wallet size={21} color="#111216" strokeWidth={2} />
            </button>

            {menuOpen && (
              <div
                role="menu"
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 42,
                  width: 230,
                  background: '#ffffff',
                  border: '1px solid var(--border-light)',
                  borderRadius: 16,
                  boxShadow: '0 14px 36px rgba(15,23,42,0.18)',
                  padding: 8,
                  zIndex: 50,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 10,
                      background: 'linear-gradient(135deg, #fff1f5 0%, #fffbeb 100%)',
                      border: '1px solid #fecdd3',
                      marginBottom: 2,
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: '0.84rem', color: '#111216' }}>
                      {currentUser.displayName}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)' }}>
                      @{currentUser.username} · {currentUser.role.toUpperCase()}
                    </div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 900, color: '#ff245b', marginTop: 4 }}>
                      Wallet: {formatMoney(currentUser.balanceCents)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="wn-btn"
                    style={{ justifyContent: 'flex-start', border: 'none', borderRadius: 9, padding: '8px 10px' }}
                    onClick={() => {
                      setMenuOpen(false);
                      navigate('/profile');
                    }}
                  >
                    <UserIcon size={14} /> My Account & Wallet
                  </button>
                  {currentUser.role === 'seller' || currentUser.role === 'admin' ? (
                    <button
                      type="button"
                      className="wn-btn"
                      style={{ justifyContent: 'flex-start', border: 'none', borderRadius: 9, padding: '8px 10px' }}
                      onClick={() => {
                        setMenuOpen(false);
                        navigate('/studio');
                      }}
                    >
                      <Store size={14} /> Seller Studio
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="wn-btn"
                        style={{ justifyContent: 'flex-start', border: 'none', borderRadius: 9, padding: '8px 10px' }}
                        onClick={() => {
                          setMenuOpen(false);
                          navigate('/orders');
                        }}
                      >
                        <Package size={14} /> My Orders
                      </button>
                      <button
                        type="button"
                        className="wn-btn"
                        style={{ justifyContent: 'flex-start', border: 'none', borderRadius: 9, padding: '8px 10px' }}
                        onClick={() => {
                          setMenuOpen(false);
                          navigate('/cart');
                        }}
                      >
                        <ShoppingBag size={14} /> My Cart
                      </button>
                    </>
                  )}
                  {currentUser.role === 'admin' && (
                    <button
                      type="button"
                      className="wn-btn"
                      style={{ justifyContent: 'flex-start', border: 'none', borderRadius: 9, padding: '8px 10px' }}
                      onClick={() => {
                        setMenuOpen(false);
                        navigate('/admin');
                      }}
                    >
                      <Shield size={14} /> Admin Console
                    </button>
                  )}
                  <button
                    type="button"
                    className="wn-btn"
                    style={{
                      justifyContent: 'flex-start',
                      border: 'none',
                      borderRadius: 9,
                      padding: '8px 10px',
                      color: '#e11d48',
                      background: '#fff1f2',
                      marginTop: 2,
                    }}
                    onClick={() => {
                      setMenuOpen(false);
                      onLogout();
                    }}
                  >
                    <LogOut size={14} /> Log Out
                  </button>
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            className="wn-btn"
            onClick={() => navigate('/login')}
            aria-label="Wallet and Sign In"
            style={{ padding: '6px', border: 'none', background: 'transparent', position: 'relative', flexShrink: 0 }}
          >
            <Wallet size={21} color="#111216" strokeWidth={2} />
          </button>
        )}

        <button
          type="button"
          className="wn-btn"
          onClick={onOpenNotifications}
          style={{ padding: '6px', border: 'none', background: 'transparent', position: 'relative', flexShrink: 0 }}
          aria-label="Notifications"
        >
          <Bell size={21} color="#111216" strokeWidth={2} />
          {unreadNotifications > 0 && (
            <span
              style={{
                position: 'absolute',
                top: -1,
                right: -1,
                background: 'var(--brand-gradient)',
                color: '#fff',
                fontSize: '0.62rem',
                fontWeight: 800,
                borderRadius: 999,
                minWidth: 16,
                height: 16,
                padding: '0 4px',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              {unreadNotifications}
            </span>
          )}
        </button>
      </div>
    </header>
  );
};
