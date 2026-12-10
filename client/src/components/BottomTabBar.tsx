import React from 'react';
import { Compass, Home, Plus, ShoppingBag, User as UserIcon } from 'lucide-react';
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
        <Home size={20} strokeWidth={path === '/' ? 2.6 : 2} />
        <span>Home</span>
      </button>

      <button
        type="button"
        className={`tab-item ${path === '/browse' ? 'active' : ''}`}
        onClick={() => navigate('/browse')}
      >
        <Compass size={20} strokeWidth={path === '/browse' ? 2.6 : 2} />
        <span>Browse</span>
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
        <span>Activity</span>
      </button>

      <button
        type="button"
        className={`tab-item ${path === '/profile' ? 'active' : ''}`}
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
