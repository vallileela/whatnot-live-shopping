import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ApiError, api, getStoredToken, setStoredToken } from './lib/api';
import { BackNavProvider } from './lib/backNav';
import { getSocket } from './lib/socket';
import { NotificationItem, User, UserRole } from './types';
import { Navbar } from './components/Navbar';
import { BottomTabBar } from './components/BottomTabBar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThumbnailFeedPage } from './pages/ThumbnailFeedPage';
import { FeedPage } from './pages/FeedPage';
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
import { LoginPage } from './pages/LoginPage';

interface ProtectedRouteProps {
  currentUser: User | null;
  authLoading: boolean;
  children: React.ReactElement;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ currentUser, authLoading, children }) => {
  const location = useLocation();
  if (authLoading) {
    return (
      <div className="mobile-feed-body" style={{ alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--muted-light)' }}>
          Restoring session...
        </div>
      </div>
    );
  }
  if (!currentUser) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return children;
};

interface ShellProps {
  currentUser: User | null;
  authLoading: boolean;
  sessionError: string | null;
  onRetrySession: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onLogin: (identifier: string, password: string) => Promise<User>;
  onRegister: (payload: {
    username: string;
    email: string;
    password: string;
    displayName: string;
    role: UserRole;
  }) => Promise<User>;
  onLogout: (navigateFn?: (to: string, opts?: { replace?: boolean }) => void) => void;
  onTopUp: () => Promise<void>;
  onRefreshUser: () => void;
  onUserUpdated: (u: User) => void;
  cartCount: number;
  unreadNotifications: number;
  onRefreshCounts: () => void;
}

const MobileShell: React.FC<ShellProps> = ({
  currentUser,
  authLoading,
  sessionError,
  onRetrySession,
  searchQuery,
  onSearchChange,
  onLogin,
  onRegister,
  onLogout,
  onTopUp,
  onRefreshUser,
  onUserUpdated,
  cartCount,
  unreadNotifications,
  onRefreshCounts,
}) => {
  const location = useLocation();
  const navigate = useNavigate();

  const path = location.pathname;
  const inLiveRoom = path.startsWith('/shows/');
  const inVerticalFeed = path.startsWith('/reels');
  const inLogin = path === '/login';
  const isWideWorkspace = path.startsWith('/studio') || path.startsWith('/admin');

  const requireAuth = useCallback(() => {
    navigate('/login', { state: { from: location } });
  }, [location, navigate]);

  const handleLogoutClick = useCallback(() => {
    onLogout(navigate);
  }, [navigate, onLogout]);

  return (
    <div className="device-stage">
      <div className="desktop-demo-bar">
        <span>
          <strong>SHOPON Live Commerce</strong> ·{' '}
          {currentUser ? `@${currentUser.username} (${currentUser.role})` : 'Not signed in'}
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
          {(currentUser?.role === 'seller' || currentUser?.role === 'admin') && (
            <button
              type="button"
              className="wn-btn"
              style={{ padding: '4px 10px', fontSize: '0.72rem' }}
              onClick={() => navigate('/studio')}
            >
              Seller Studio
            </button>
          )}
          {currentUser ? (
            <button
              type="button"
              className="wn-btn wn-btn-brand"
              style={{ padding: '4px 10px', fontSize: '0.72rem' }}
              onClick={handleLogoutClick}
            >
              Log Out
            </button>
          ) : (
            <button
              type="button"
              className="wn-btn wn-btn-brand"
              style={{ padding: '4px 10px', fontSize: '0.72rem' }}
              onClick={() => navigate('/login')}
            >
              Sign In
            </button>
          )}
        </div>
      </div>

      <div className={`phone-frame ${isWideWorkspace ? 'wide' : ''}`}>
        {!inLiveRoom && !inVerticalFeed && !inLogin && (
          <Navbar
            currentUser={currentUser}
            searchQuery={searchQuery}
            onSearchChange={onSearchChange}
            onLogout={handleLogoutClick}
            cartCount={cartCount}
            unreadNotifications={unreadNotifications}
            onOpenCart={() => navigate('/cart')}
            onOpenNotifications={() => navigate('/notifications')}
          />
        )}

        {sessionError && !inLogin && (
          <div
            role="alert"
            style={{
              background: '#fff1f2',
              borderBottom: '1px solid #fecdd3',
              color: '#be123c',
              padding: '7px 12px',
              fontSize: '0.75rem',
              fontWeight: 700,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <span>{sessionError}</span>
            <button type="button" className="wn-btn" style={{ padding: '3px 9px', fontSize: '0.7rem' }} onClick={onRetrySession}>
              Retry
            </button>
          </div>
        )}

        <main className="app-screen" style={{ background: inLiveRoom || inVerticalFeed ? '#090a0e' : '#ffffff' }}>
          <Routes>
            <Route
              path="/login"
              element={
                <LoginPage
                  currentUser={currentUser}
                  onLogin={onLogin}
                  onRegister={onRegister}
                />
              }
            />
            <Route
              path="/"
              element={
                <ThumbnailFeedPage
                  searchQuery={searchQuery}
                  currentUser={currentUser}
                  onRequireAuth={requireAuth}
                  onCartUpdated={onRefreshCounts}
                />
              }
            />
            <Route
              path="/reels"
              element={
                <FeedPage
                  currentUser={currentUser}
                  onRequireAuth={requireAuth}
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
                  onRequireAuth={requireAuth}
                  onCartUpdated={onRefreshCounts}
                />
              }
            />
            <Route
              path="/products/:id"
              element={
                <ProductDetailPage
                  currentUser={currentUser}
                  onRequireAuth={requireAuth}
                  onCartUpdated={onRefreshCounts}
                />
              }
            />
            <Route
              path="/sellers/:id"
              element={<SellerProfilePage currentUser={currentUser} onRequireAuth={requireAuth} />}
            />
            <Route
              path="/shows/:id"
              element={
                <ShowRoomPage
                  currentUser={currentUser}
                  onRefreshUser={onRefreshUser}
                  onRequireAuth={requireAuth}
                />
              }
            />
            <Route
              path="/studio"
              element={
                <ProtectedRoute currentUser={currentUser} authLoading={authLoading}>
                  <SellerStudioPage currentUser={currentUser} onLogout={handleLogoutClick} />
                </ProtectedRoute>
              }
            />
            <Route
              path="/cart"
              element={
                <ProtectedRoute currentUser={currentUser} authLoading={authLoading}>
                  <CartPage
                    currentUser={currentUser}
                    onRequireAuth={requireAuth}
                    onRefreshUser={onRefreshUser}
                    onCartUpdated={onRefreshCounts}
                  />
                </ProtectedRoute>
              }
            />
            <Route
              path="/orders"
              element={
                <ProtectedRoute currentUser={currentUser} authLoading={authLoading}>
                  <OrdersPage currentUser={currentUser} onRequireAuth={requireAuth} />
                </ProtectedRoute>
              }
            />
            <Route
              path="/notifications"
              element={
                <ProtectedRoute currentUser={currentUser} authLoading={authLoading}>
                  <NotificationsPage
                    currentUser={currentUser}
                    onRequireAuth={requireAuth}
                    onNotificationsRead={onRefreshCounts}
                  />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute currentUser={currentUser} authLoading={authLoading}>
                  <AdminPage currentUser={currentUser} onRequireAuth={requireAuth} />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute currentUser={currentUser} authLoading={authLoading}>
                  <ProfilePage
                    currentUser={currentUser}
                    onTopUp={onTopUp}
                    onLogout={handleLogoutClick}
                    onUserUpdated={onUserUpdated}
                  />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>

        {!inLiveRoom && !inLogin && <BottomTabBar currentUser={currentUser} cartCount={cartCount} />}
      </div>
    </div>
  );
};

export const App: React.FC = () => {
  const socket = useMemo(() => getSocket(), []);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [cartCount, setCartCount] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [showSplash, setShowSplash] = useState(() => !sessionStorage.getItem('shopon_splash_shown'));

  useEffect(() => {
    if (!showSplash) return;
    sessionStorage.setItem('shopon_splash_shown', '1');
    const t = setTimeout(() => setShowSplash(false), 1250);
    return () => clearTimeout(t);
  }, [showSplash]);

  const refreshCounts = useCallback(async () => {
    if (!getStoredToken()) {
      setCartCount(0);
      setUnreadNotifications(0);
      return;
    }
    try {
      const [cart, notifs, dmRes] = await Promise.all([
        api.getCart(),
        api.getNotifications(),
        api.getDirectMessages().catch(() => ({ messages: [], unreadCount: 0 })),
      ]);
      setCartCount(cart.reduce((acc, i) => acc + i.quantity, 0));
      setUnreadNotifications(notifs.filter((n: NotificationItem) => !n.isRead).length + dmRes.unreadCount);
    } catch {
      // ignore background count refresh errors
    }
  }, []);

  // Restore session cleanly ONLY if a persisted token exists (never auto-login demo accounts)
  const initSession = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setCurrentUser(null);
      setAuthLoading(false);
      setSessionError(null);
      return;
    }

    setAuthLoading(true);
    setSessionError(null);
    try {
      const me = await api.getMe();
      setCurrentUser(me);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403 || err.status === 404)) {
        setStoredToken(null);
        setCurrentUser(null);
      } else {
        setSessionError('Unable to verify session. Check your connection.');
      }
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void initSession();
  }, [initSession]);

  useEffect(() => {
    if (!currentUser) {
      setCartCount(0);
      setUnreadNotifications(0);
      return;
    }
    socket.emit('user:register-socket', { userId: currentUser.id });
    void refreshCounts();

    const onNewNotif = () => {
      setUnreadNotifications((n) => n + 1);
    };
    socket.on('notification:new', onNewNotif);
    socket.on('dm:new', onNewNotif);
    return () => {
      socket.off('notification:new', onNewNotif);
      socket.off('dm:new', onNewNotif);
    };
  }, [currentUser, refreshCounts, socket]);

  const refreshCurrentUser = useCallback(async () => {
    if (!getStoredToken()) return;
    try {
      const updated = await api.getMe();
      setCurrentUser(updated);
      void refreshCounts();
    } catch {
      // ignore
    }
  }, [refreshCounts]);

  const handleLogin = async (identifier: string, password: string): Promise<User> => {
    const res = await api.login(identifier, password);
    if (!res?.user?.id || !res?.token) {
      throw new Error('Backend server returned an invalid login response. Check Backend Server Connection.');
    }
    setStoredToken(res.token);
    localStorage.removeItem('shopon_demo_user_id');
    setSessionError(null);
    setCurrentUser(res.user);
    return res.user;
  };

  const handleRegister = async (payload: {
    username: string;
    email: string;
    password: string;
    displayName: string;
    role: UserRole;
  }): Promise<User> => {
    const res = await api.register(payload);
    if (!res?.user?.id || !res?.token) {
      throw new Error('Backend server returned an invalid registration response.');
    }
    setStoredToken(res.token);
    localStorage.removeItem('shopon_demo_user_id');
    setSessionError(null);
    setCurrentUser(res.user);
    return res.user;
  };

  const handleLogout = useCallback(
    (navigateFn?: (to: string, opts?: { replace?: boolean }) => void) => {
      setStoredToken(null);
      localStorage.removeItem('shopon_demo_user_id');
      setCurrentUser(null);
      setSessionError(null);
      setCartCount(0);
      setUnreadNotifications(0);
      socket.disconnect();
      socket.connect();
      navigateFn?.('/login', { replace: true });
    },
    [socket],
  );

  const handleTopUp = async () => {
    if (!currentUser) return;
    const updated = await api.topUp(currentUser.id, 50000);
    setCurrentUser(updated);
  };

  return (
    <ErrorBoundary>
      {showSplash && (
        <div className="shopon-splash" aria-hidden="true">
          <div className="shopon-splash-art-wrap">
            <img
              src="/shopon-splash-art.jpg"
              alt="SHOPON Live Shopping"
              className="shopon-splash-art"
            />
            <div className="shopon-splash-brand-pill">
              <span className="shopon-splash-wordmark">SHOPON</span>
              <span className="shopon-splash-tagline">LIVE AUCTIONS & DROPS</span>
            </div>
          </div>
        </div>
      )}

      <BrowserRouter>
        <BackNavProvider>
          <MobileShell
            currentUser={currentUser}
            authLoading={authLoading}
            sessionError={sessionError}
            onRetrySession={() => void initSession()}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onLogin={handleLogin}
            onRegister={handleRegister}
            onLogout={handleLogout}
            onTopUp={handleTopUp}
            onRefreshUser={refreshCurrentUser}
            onUserUpdated={(u) => setCurrentUser(u)}
            cartCount={cartCount}
            unreadNotifications={unreadNotifications}
            onRefreshCounts={refreshCounts}
          />
        </BackNavProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
};

export default App;
