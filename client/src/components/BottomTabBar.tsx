import React from 'react';
import { Compass, Home, Plus, ShoppingCart, User as UserIcon } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { User } from '../types';

interface BottomTabBarProps {
  currentUser: User | null;
  cartCount?: number;
}

export const BottomTabBar: React.FC<BottomTabBarProps> = ({ currentUser, cartCount = 0 }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const path = location.pathname;

  const isHome = path === '/';
  const isExplore = path.startsWith('/browse') || path.startsWith('/products');
  const isSell = path === '/studio';
  const isCart = path === '/cart';
  const isAccount = path === '/profile' || path === '/orders' || path === '/notifications';

  return (
    <nav className="bottom-tabs" aria-label="Primary Navigation">
      <button
        type="button"
        className={`tab-item ${isHome ? 'active' : ''}`}
        onClick={() => navigate('/')}
      >
        <Home
          size={21}
          strokeWidth={isHome ? 2.5 : 2}
          fill={isHome ? '#ff245b' : 'none'}
          color={isHome ? '#ff245b' : 'currentColor'}
        />
        <span>Home</span>
      </button>

      <button
        type="button"
        className={`tab-item ${isExplore ? 'active' : ''}`}
        onClick={() => navigate('/browse')}
      >
        <Compass
          size={21}
          strokeWidth={isExplore ? 2.5 : 2}
          color={isExplore ? '#ff245b' : 'currentColor'}
        />
        <span>Explore</span>
      </button>

      <button
        type="button"
        className={`tab-item ${isSell ? 'active' : ''}`}
        onClick={() => navigate('/studio')}
      >
        <span className={`tab-sell-pill ${isSell ? 'active' : ''}`}>
          <Plus size={16} strokeWidth={2.8} />
        </span>
        <span>Sell</span>
      </button>

      <button
        type="button"
        className={`tab-item ${isCart ? 'active' : ''}`}
        onClick={() => navigate('/cart')}
        style={{ position: 'relative' }}
      >
        <span style={{ position: 'relative', display: 'inline-flex' }}>
          <ShoppingCart
            size={21}
            strokeWidth={isCart ? 2.5 : 2}
            color={isCart ? '#ff245b' : 'currentColor'}
          />
          {cartCount > 0 && (
            <span className="tab-badge-pink">{cartCount}</span>
          )}
        </span>
        <span>Cart</span>
      </button>

      <button
        type="button"
        className={`tab-item ${isAccount ? 'active' : ''}`}
        onClick={() => navigate('/profile')}
      >
        {currentUser ? (
          <span
            className="avatar-circle"
            style={{
              width: 22,
              height: 22,
              fontSize: '0.68rem',
              background: isAccount ? '#ff245b' : currentUser.avatarColor,
            }}
          >
            {currentUser.username[0].toUpperCase()}
          </span>
        ) : (
          <UserIcon size={21} color={isAccount ? '#ff245b' : 'currentColor'} />
        )}
        <span>Account</span>
      </button>
    </nav>
  );
};
