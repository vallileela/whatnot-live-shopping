import React, { useEffect, useRef, useState } from 'react';
import { Bell, LogIn, LogOut, MessageSquare, Package, Search, Shield, ShoppingBag, ShoppingCart, Store, User as UserIcon } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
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
  cartCount,
  unreadNotifications,
  onOpenCart,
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
      <div className="wn-header-top" style={{ gap: 6 }}>
        <div
          className="wn-search-bar"
          style={{ flex: 1, minWidth: 0, padding: '8px 11px', border: '1px solid #d1d5db', background: '#f8f8fa' }}
        >
          <Search size={15} color="#4b5563" style={{ flexShrink: 0 }} />
          <input
            type="text"
            placeholder="Search SHOPON"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Search SHOPON"
            style={{ minWidth: 0, width: '100%', fontSize: '0.88rem' }}
          />
        </div>

        <button
          type="button"
          className="wn-btn"
          onClick={onOpenNotifications}
          style={{ padding: '5px', border: 'none', background: 'transparent', position: 'relative', flexShrink: 0 }}
          aria-label="Messages"
        >
          <MessageSquare size={19} color="#111216" />
        </button>

        <button
          type="button"
          className="wn-btn"
          onClick={onOpenNotifications}
          style={{ padding: '5px', border: 'none', background: 'transparent', position: 'relative', flexShrink: 0 }}
          aria-label="Notifications"
        >
          <Bell size={19} color="#111216" />
          {unreadNotifications > 0 && (
            <span
              style={{
                position: 'absolute',
                top: 0,
                right: 0,
                background: 'var(--brand-accent)',
                color: '#fff',
                fontSize: '0.62rem',
                fontWeight: 800,
                borderRadius: 999,
                minWidth: 16,
                height: 16,
                display: 'grid',
                placeItems: 'center',
              }}
            >
              {unreadNotifications}
            </span>
          )}
        </button>

        <button
          type="button"
          className="wn-btn"
          onClick={onOpenCart}
          style={{
            width: 34,
            height: 34,
            padding: 0,
            borderRadius: 999,
            border: '2px solid #111216',
            background: '#ffe600',
            position: 'relative',
            flexShrink: 0,
          }}
          aria-label="Cart"
        >
          <ShoppingCart size={17} color="#111216" />
          {cartCount > 0 && (
            <span
              style={{
                position: 'absolute',
                top: -4,
                right: -4,
                background: 'var(--brand-accent)',
                color: '#fff',
                fontSize: '0.62rem',
                fontWeight: 800,
                borderRadius: 999,
                minWidth: 16,
                height: 16,
                display: 'grid',
                placeItems: 'center',
              }}
            >
              {cartCount}
            </span>
          )}
        </button>

        {currentUser ? (
          <div ref={menuRef} style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Account menu"
              aria-expanded={menuOpen}
              style={{
                width: 34,
                height: 34,
                borderRadius: 999,
                border: '2px solid #ffe600',
                background: currentUser.avatarColor || '#111216',
                color: '#ffffff',
                display: 'grid',
                placeItems: 'center',
                cursor: 'pointer',
                fontWeight: 900,
                fontSize: '0.78rem',
                flexShrink: 0,
              }}
            >
              {currentUser.username[0].toUpperCase()}
            </button>

            {menuOpen && (
              <div
                role="menu"
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 42,
                  width: 220,
                  background: '#ffffff',
                  border: '1px solid var(--border-light)',
                  borderRadius: 14,
                  boxShadow: '0 14px 36px rgba(15,23,42,0.18)',
                  padding: 8,
                  zIndex: 50,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                  <div style={{ padding: '6px 8px', borderBottom: '1px solid var(--border-light)' }}>
                    <div style={{ fontWeight: 800, fontSize: '0.84rem' }}>{currentUser.displayName}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)' }}>
                      @{currentUser.username} · {currentUser.role.toUpperCase()}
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
                    <UserIcon size={14} /> My Account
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
            className="wn-btn wn-btn-brand"
            onClick={() => navigate('/login')}
            style={{ padding: '6px 10px', fontSize: '0.72rem', flexShrink: 0, whiteSpace: 'nowrap' }}
          >
            <LogIn size={12} />
            Sign In
          </button>
        )}
      </div>
    </header>
  );
};
