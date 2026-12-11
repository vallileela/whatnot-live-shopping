import React from 'react';
import { Bell, Search, ShoppingCart, User as UserIcon } from 'lucide-react';
import { User } from '../types';

interface NavbarProps {
  currentUser: User | null;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onOpenAuth: () => void;
  cartCount: number;
  unreadNotifications: number;
  onOpenCart: () => void;
  onOpenNotifications: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  searchQuery,
  onSearchChange,
  onOpenAuth,
  cartCount,
  unreadNotifications,
  onOpenCart,
  onOpenNotifications,
}) => {
  return (
    <header className="wn-header" style={{ paddingBottom: 10 }}>
      <div className="wn-header-top" style={{ gap: 8 }}>
        <div className="wn-search-bar" style={{ flex: 1, padding: '9px 13px', border: '1px solid #d1d5db', background: '#ffffff' }}>
          <Search size={16} color="#4b5563" />
          <input
            type="text"
            placeholder="Search SHOPON"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>

        <button
          type="button"
          className="wn-btn"
          onClick={onOpenCart}
          style={{ padding: '7px', border: 'none', background: 'transparent', position: 'relative' }}
          aria-label="Cart"
        >
          <ShoppingCart size={20} color="#111216" />
          {cartCount > 0 && (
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
              {cartCount}
            </span>
          )}
        </button>

        <button
          type="button"
          className="wn-btn"
          onClick={onOpenNotifications}
          style={{ padding: '7px', border: 'none', background: 'transparent', position: 'relative' }}
          aria-label="Notifications"
        >
          <Bell size={20} color="#111216" />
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
          onClick={onOpenAuth}
          aria-label="Switch account"
          style={{
            width: 34,
            height: 34,
            borderRadius: 999,
            border: '2px solid #ffe600',
            background: '#111216',
            color: '#ffe600',
            display: 'grid',
            placeItems: 'center',
            cursor: 'pointer',
            fontWeight: 900,
            fontSize: '0.78rem',
            flexShrink: 0,
          }}
        >
          {currentUser ? currentUser.username[0].toUpperCase() : <UserIcon size={16} />}
        </button>
      </div>
    </header>
  );
};
