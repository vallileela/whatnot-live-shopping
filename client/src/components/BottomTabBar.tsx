import React from 'react';
import { Compass, Flame, Plus, ShoppingBag, User as UserIcon } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { User } from '../types';

interface BottomTabBarProps {
  currentUser: User | null;
}

export const BottomTabBar: React.FC<BottomTabBarProps> = ({ currentUser }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const path = location.pathname;

  return (
    <nav className="bottom-tabs" aria-label="Primary Navigation">
      <button
        type="button"
        className={`tab-item ${path === '/' ? 'active' : ''}`}
        onClick={() => navigate('/')}
      >
        <Flame size={20} strokeWidth={path === '/' ? 2.6 : 2} />
        <span>Feed</span>
      </button>

      <button
        type="button"
        className={`tab-item ${path.startsWith('/browse') || path.startsWith('/products') ? 'active' : ''}`}
        onClick={() => navigate('/browse')}
      >
        <Compass size={20} strokeWidth={path.startsWith('/browse') ? 2.6 : 2} />
        <span>Shop</span>
      </button>

      <button
        type="button"
        className={`tab-item ${path === '/studio' ? 'active' : ''}`}
        onClick={() => navigate('/studio')}
      >
        <span className="tab-sell-pill">
          <Plus size={18} strokeWidth={2.8} />
        </span>
        <span>Sell</span>
      </button>

      <button
        type="button"
        className={`tab-item ${path === '/orders' ? 'active' : ''}`}
        onClick={() => navigate('/orders')}
      >
        <ShoppingBag size={20} strokeWidth={path === '/orders' ? 2.6 : 2} />
        <span>Orders</span>
      </button>

      <button
        type="button"
        className={`tab-item ${path === '/profile' || path === '/admin' ? 'active' : ''}`}
        onClick={() => navigate('/profile')}
      >
        {currentUser ? (
          <span
            className="avatar-circle"
            style={{ width: 22, height: 22, fontSize: '0.68rem', background: currentUser.avatarColor }}
          >
            {currentUser.username[0].toUpperCase()}
          </span>
        ) : (
          <UserIcon size={20} />
        )}
        <span>Profile</span>
      </button>
    </nav>
  );
};
