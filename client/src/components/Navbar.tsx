import React from 'react';
import { Link } from 'react-router-dom';
import { Search, Wallet } from 'lucide-react';
import { User } from '../types';
import { formatMoney } from '../lib/api';

interface NavbarProps {
  currentUser: User | null;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onOpenAuth: () => void;
  onTopUp: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  searchQuery,
  onSearchChange,
  onOpenAuth,
  onTopUp,
}) => {
  return (
    <header className="wn-header">
      <div className="wn-header-top">
        <Link to="/" className="wn-logo">
          <span className="wn-logo-mark">W</span>
          <span>whatnot</span>
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {currentUser && (
            <button
              type="button"
              className="wn-btn"
              onClick={onTopUp}
              title="Tap to add +$500 demo funds"
              style={{ padding: '5px 10px', fontSize: '0.76rem' }}
            >
              <Wallet size={13} color="#111216" />
              {formatMoney(currentUser.balanceCents)}
            </button>
          )}
          <button
            type="button"
            className="wn-btn wn-btn-yellow"
            onClick={onOpenAuth}
            style={{ padding: '5px 10px', fontSize: '0.76rem' }}
          >
            {currentUser ? `@${currentUser.username}` : 'Sign In'}
          </button>
        </div>
      </div>

      <div className="wn-search-bar">
        <Search size={15} color="#6b7280" />
        <input
          type="text"
          placeholder="Search Whatnot shows, sellers..."
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>
    </header>
  );
};
