import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api, getStoredToken, setStoredToken } from './lib/api';
import { getSocket } from './lib/socket';
import { NotificationItem, User, UserRole } from './types';
import { Navbar } from './components/Navbar';
import { BottomTabBar } from './components/BottomTabBar';
import { AuthModal } from './components/AuthModal';
import { FeedPage } from './pages/FeedPage';
import { ThumbnailFeedPage } from './pages/ThumbnailFeedPage';
import { BrowsePage } from './pages/BrowsePage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { SellerProfilePage } from './pages/SellerProfilePage';
import { ShowRoomPage } from './pages/ShowRoomPage';
import { SellerStudioPage } from './pages/SellerStudioPage';
import { CartPage } from './pages/CartPage';
import { OrdersPage } from './pages/OrdersPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { AdminPage } from './pages/AdminPage';
import { ProfilePage } from './pages/ProfilePage';

interface ShellProps {
  users: User[];
  currentUser: User | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenAuth: () => void;
  onDemoLogin: (u: User) => Promise<void>;
  onLogin: (identifier: string, password: string) => Promise<void>;
  onRegister: (payload: {
    username: string;
    email: string;
    password: string;
    displayName: string;
    role: UserRole;
  }) => Promise<void>;
  onTopUp: () => void;
  onRefreshUser: () => void;
  onUserUpdated: (u: User) => void;
  showAuthModal: boolean;
  onCloseAuth: () => void;
  cartCount: number;
  unreadNotifications: number;
  onRefreshCounts: () => void;
}

const MobileShell: React.FC<ShellProps> = ({
  users,
  currentUser,
  searchQuery,
  onSearchChange,
  onOpenAuth,
  onDemoLogin,
  onLogin,
  onRegister,
  onTopUp,
  onRefreshUser,
  onUserUpdated,
  showAuthModal,
  onCloseAuth,
  cartCount,
  unreadNotifications,
  onRefreshCounts,
}) => {
  const location = useLocation();
  const navigate = useNavigate();

  const path = location.pathname;
  const inLiveRoom = path.startsWith('/shows/');
  const inVerticalFeed = path.startsWith('/reels');
  const isWideWorkspace = path.startsWith('/studio') || path.startsWith('/admin');

  return (
    <div className="device-stage">
      <div className="desktop-demo-bar">
        <span>
          <strong>SHOPON Live Commerce</strong> ·{' '}
          {currentUser ? `@${currentUser.username} (${currentUser.role})` : 'Guest'}
        </span>
        <div style={{ display: 'flex', gap: 6 }}>
          {currentUser?.role === 'admin' && (
            <button
              type="button"
              className="wn-btn"
              style={{ padding: '4px 10px', fontSize: '0.72rem' }}
              onClick={() => navigate('/admin')}
            >
              Admin
            </button>
          )}
          <button
            type="button"
            className="wn-btn wn-btn-brand"
            style={{ padding: '4px 10px', fontSize: '0.72rem' }}
            onClick={onOpenAuth}
          >
            Switch Account / Sign In
          </button>
        </div>
      </div>

      <div className={`phone-frame ${isWideWorkspace ? 'wide' : ''}`}>
        {!inLiveRoom && !inVerticalFeed && (
          <Navbar
            currentUser={currentUser}
            searchQuery={searchQuery}
            onSearchChange={onSearchChange}
            onOpenAuth={onOpenAuth}
            cartCount={cartCount}
            unreadNotifications={unreadNotifications}
            onOpenCart={() => navigate('/cart')}
            onOpenNotifications={() => navigate('/notifications')}
          />
        )}

        <main className="app-screen" style={{ background: inLiveRoom || inVerticalFeed ? '#090a0e' : '#ffffff' }}>
          <Routes>
            <Route
              path="/"
              element={
                <ThumbnailFeedPage
                  searchQuery={searchQuery}
                  currentUser={currentUser}
                  onRequireAuth={onOpenAuth}
                  onCartUpdated={onRefreshCounts}
                />
              }
            />
            <Route
              path="/reels"
              element={
                <FeedPage
                  currentUser={currentUser}
                  onRequireAuth={onOpenAuth}
                  onCartUpdated={onRefreshCounts}
                />
              }
            />
            <Route
              path="/browse"
              element={
                <BrowsePage
                  searchQuery={searchQuery}
                  currentUser={currentUser}
                  onRequireAuth={onOpenAuth}
                  onCartUpdated={onRefreshCounts}
                />
              }
            />
            <Route
              path="/products/:id"
              element={
                <ProductDetailPage
                  currentUser={currentUser}
                  onRequireAuth={onOpenAuth}
                  onCartUpdated={onRefreshCounts}
                />
              }
            />
            <Route
              path="/sellers/:id"
              element={<SellerProfilePage currentUser={currentUser} onRequireAuth={onOpenAuth} />}
            />
            <Route
              path="/shows/:id"
              element={
                <ShowRoomPage
                  currentUser={currentUser}
                  onRefreshUser={onRefreshUser}
                  onRequireAuth={onOpenAuth}
                />
              }
            />
            <Route
              path="/studio"
              element={<SellerStudioPage currentUser={currentUser} onRequireAuth={onOpenAuth} />}
            />
            <Route
              path="/cart"
              element={
                <CartPage
                  currentUser={currentUser}
                  onRequireAuth={onOpenAuth}
                  onRefreshUser={onRefreshUser}
                  onCartUpdated={onRefreshCounts}
                />
              }
            />
            <Route
              path="/orders"
              element={<OrdersPage currentUser={currentUser} onRequireAuth={onOpenAuth} />}
            />
            <Route
              path="/notifications"
              element={
                <NotificationsPage
                  currentUser={currentUser}
                  onRequireAuth={onOpenAuth}
                  onNotificationsRead={onRefreshCounts}
                />
              }
            />
            <Route
              path="/admin"
              element={<AdminPage currentUser={currentUser} onRequireAuth={onOpenAuth} />}
            />
            <Route
              path="/profile"
              element={
                <ProfilePage
                  currentUser={currentUser}
                  users={users}
                  onDemoLogin={onDemoLogin}
                  onTopUp={onTopUp}
                  onOpenAuth={onOpenAuth}
                  onUserUpdated={onUserUpdated}
                />
              }
            />
          </Routes>
        </main>

        {!inLiveRoom && <BottomTabBar currentUser={currentUser} />}

        {showAuthModal && (
          <AuthModal
            users={users}
            currentUser={currentUser}
            onDemoLogin={onDemoLogin}
            onLogin={onLogin}
            onRegister={onRegister}
            onClose={onCloseAuth}
          />
        )}
      </div>
    </div>
  );
};

export const App: React.FC = () => {
  const socket = useMemo(() => getSocket(), []);
  const [users, setUsers] = useState<User[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setShowSplash(false), 950);
    return () => clearTimeout(t);
  }, []);

  const refreshCounts = useCallback(async () => {
    if (!getStoredToken()) {
      setCartCount(0);
      setUnreadNotifications(0);
      return;
    }
    try {
      const [cart, notifs] = await Promise.all([api.getCart(), api.getNotifications()]);
      setCartCount(cart.reduce((acc, i) => acc + i.quantity, 0));
      setUnreadNotifications(notifs.filter((n: NotificationItem) => !n.isRead).length);
    } catch {
      // ignore
    }
  }, []);

  const initSession = useCallback(async () => {
    const list = await api.getUsers();
    setUsers(list);

    if (getStoredToken()) {
      try {
        const me = await api.getMe();
        setCurrentUser(me);
        return;
      } catch {
        setStoredToken(null);
      }
    }

    const savedDemoId = localStorage.getItem('shopon_demo_user_id');
    const defaultUser = list.find((u) => u.id === savedDemoId) ?? list.find((u) => u.role === 'buyer') ?? list[0];
    if (defaultUser) {
      try {
        const res = await api.demoLogin(defaultUser.id);
        setStoredToken(res.token);
        setCurrentUser(res.user);
        localStorage.setItem('shopon_demo_user_id', res.user.id);
      } catch {
        setCurrentUser(defaultUser);
      }
    }
  }, []);

  useEffect(() => {
    initSession();
  }, [initSession]);

  useEffect(() => {
    if (!currentUser) return;
    socket.emit('user:register-socket', { userId: currentUser.id });
    refreshCounts();

    const onNewNotif = () => {
      setUnreadNotifications((n) => n + 1);
    };
    socket.on('notification:new', onNewNotif);
    return () => {
      socket.off('notification:new', onNewNotif);
    };
  }, [currentUser, refreshCounts, socket]);

  const refreshCurrentUser = useCallback(async () => {
    if (!currentUser) return;
    try {
      const updated = await api.getUser(currentUser.id);
      setCurrentUser(updated);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      refreshCounts();
    } catch {
      // ignore
    }
  }, [currentUser, refreshCounts]);

  const handleDemoLogin = async (user: User) => {
    localStorage.setItem('shopon_demo_user_id', user.id);
    try {
      const res = await api.demoLogin(user.id);
      setStoredToken(res.token);
      setCurrentUser(res.user);
    } catch {
      // Fallback when connected to legacy backend without /api/auth/demo-login
      setStoredToken(null);
      setCurrentUser(user);
    }
  };

  const handleLogin = async (identifier: string, password: string) => {
    const res = await api.login(identifier, password);
    setStoredToken(res.token);
    setCurrentUser(res.user);
  };

  const handleRegister = async (payload: {
    username: string;
    email: string;
    password: string;
    displayName: string;
    role: UserRole;
  }) => {
    const res = await api.register(payload);
    setStoredToken(res.token);
    setCurrentUser(res.user);
    const list = await api.getUsers();
    setUsers(list);
  };

  const handleTopUp = async () => {
    if (!currentUser) return;
    const updated = await api.topUp(currentUser.id, 50000);
    setCurrentUser(updated);
    setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
  };

  return (
    <>
      {showSplash && (
        <div className="shopon-splash" aria-hidden="true">
          <img src="/shopon-logo.jpg" alt="SHOPON" />
          <div style={{ fontWeight: 900, fontSize: '1.4rem', letterSpacing: '0.06em' }}>SHOPON</div>
        </div>
      )}

      <BrowserRouter>
        <MobileShell
          users={users}
          currentUser={currentUser}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenAuth={() => setShowAuthModal(true)}
          onDemoLogin={handleDemoLogin}
          onLogin={handleLogin}
          onRegister={handleRegister}
          onTopUp={handleTopUp}
          onRefreshUser={refreshCurrentUser}
          onUserUpdated={(u) => setCurrentUser(u)}
          showAuthModal={showAuthModal}
          onCloseAuth={() => setShowAuthModal(false)}
          cartCount={cartCount}
          unreadNotifications={unreadNotifications}
          onRefreshCounts={refreshCounts}
        />
      </BrowserRouter>
    </>
  );
};

export default App;
