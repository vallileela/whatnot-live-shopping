import React from 'react';
import { Link } from 'react-router-dom';
import { Bell, Search, ShoppingCart } from 'lucide-react';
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
    <header className="wn-header">
      <div className="wn-header-top">
        <Link to="/" className="wn-logo">
          <img src="/shopon-logo.jpg" alt="SHOPON" className="wn-logo-img" />
          <span>SHOPON</span>
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="wn-btn"
            onClick={onOpenNotifications}
            style={{ padding: '6px 9px', position: 'relative' }}
            aria-label="Notifications"
          >
            <Bell size={15} />
            {unreadNotifications > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: -3,
                  right: -3,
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
            style={{ padding: '6px 9px', position: 'relative' }}
            aria-label="Cart"
          >
            <ShoppingCart size={15} />
            {cartCount > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: -3,
                  right: -3,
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
            className="wn-btn wn-btn-brand"
            onClick={onOpenAuth}
            style={{ padding: '6px 11px', fontSize: '0.74rem' }}
          >
            {currentUser ? `@${currentUser.username}` : 'Sign In'}
          </button>
        </div>
      </div>

      <div className="wn-search-bar">
        <Search size={15} color="#6b7280" />
        <input
          type="text"
          placeholder="Search SHOPON products, live shows, sellers..."
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>
    </header>
  );
};
