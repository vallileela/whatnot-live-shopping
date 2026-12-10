import React, { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { api } from './lib/api';
import { User, UserRole } from './types';
import { Navbar } from './components/Navbar';
import { BottomTabBar } from './components/BottomTabBar';
import { AuthModal } from './components/AuthModal';
import { HomePage } from './pages/HomePage';
import { ShowRoomPage } from './pages/ShowRoomPage';
import { SellerStudioPage } from './pages/SellerStudioPage';
import { OrdersPage } from './pages/OrdersPage';
import { ProfilePage } from './pages/ProfilePage';

const STORAGE_USER_KEY = 'whatnot_mvp_user_id';

interface ShellProps {
  users: User[];
  currentUser: User | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenAuth: () => void;
  onTopUp: () => void;
  onSelectUser: (u: User) => void;
  onRefreshUser: () => void;
  showAuthModal: boolean;
  onCloseAuth: () => void;
  onCreateOrLogin: (username: string, displayName: string, role: UserRole) => Promise<void>;
}

const MobileShell: React.FC<ShellProps> = ({
  users,
  currentUser,
  searchQuery,
  onSearchChange,
  onOpenAuth,
  onTopUp,
  onSelectUser,
  onRefreshUser,
  showAuthModal,
  onCloseAuth,
  onCreateOrLogin,
}) => {
  const location = useLocation();
  const inLiveRoom = location.pathname.startsWith('/shows/');

  return (
    <div className="device-stage">
      {/* Compact desktop-only helper bar above the mobile frame */}
      <div className="desktop-demo-bar">
        <span>
          <strong>Mobile Preview</strong> ·{' '}
          {currentUser ? `@${currentUser.username} (${currentUser.role})` : 'Guest'}
        </span>
        <button
          type="button"
          className="wn-btn wn-btn-yellow"
          style={{ padding: '4px 10px', fontSize: '0.72rem' }}
          onClick={onOpenAuth}
        >
          Switch Seller / Buyer
        </button>
      </div>

      <div className="phone-frame">
        {!inLiveRoom && (
          <Navbar
            currentUser={currentUser}
            searchQuery={searchQuery}
            onSearchChange={onSearchChange}
            onOpenAuth={onOpenAuth}
            onTopUp={onTopUp}
          />
        )}

        <main className="app-screen" style={{ background: inLiveRoom ? '#090a0e' : '#ffffff' }}>
          <Routes>
            <Route path="/" element={<HomePage searchQuery={searchQuery} />} />
            <Route path="/browse" element={<HomePage searchQuery={searchQuery} />} />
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
              element={
                <SellerStudioPage
                  currentUser={currentUser}
                  onRequireAuth={onOpenAuth}
                />
              }
            />
            <Route
              path="/orders"
              element={
                <OrdersPage
                  currentUser={currentUser}
                  onRequireAuth={onOpenAuth}
                />
              }
            />
            <Route
              path="/profile"
              element={
                <ProfilePage
                  currentUser={currentUser}
                  users={users}
                  onSelectUser={onSelectUser}
                  onTopUp={onTopUp}
                  onOpenAuth={onOpenAuth}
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
            onSelectUser={onSelectUser}
            onCreateOrLogin={onCreateOrLogin}
            onClose={onCloseAuth}
          />
        )}
      </div>
    </div>
  );
};

export const App: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAuthModal, setShowAuthModal] = useState(false);

  const loadUsers = useCallback(async () => {
    const list = await api.getUsers();
    setUsers(list);
    const savedId = localStorage.getItem(STORAGE_USER_KEY);
    const matched = list.find((u) => u.id === savedId) ?? list.find((u) => u.role === 'buyer') ?? list[0] ?? null;
    setCurrentUser(matched);
    if (matched) localStorage.setItem(STORAGE_USER_KEY, matched.id);
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const refreshCurrentUser = useCallback(async () => {
    if (!currentUser) return;
    try {
      const updated = await api.getUser(currentUser.id);
      setCurrentUser(updated);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    } catch {
      // ignore transient errors
    }
  }, [currentUser]);

  const handleSelectUser = (user: User) => {
    setCurrentUser(user);
    localStorage.setItem(STORAGE_USER_KEY, user.id);
  };

  const handleCreateOrLogin = async (username: string, displayName: string, role: UserRole) => {
    const user = await api.login(username, displayName, role);
    setCurrentUser(user);
    localStorage.setItem(STORAGE_USER_KEY, user.id);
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
    <BrowserRouter>
      <MobileShell
        users={users}
        currentUser={currentUser}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onOpenAuth={() => setShowAuthModal(true)}
        onTopUp={handleTopUp}
        onSelectUser={handleSelectUser}
        onRefreshUser={refreshCurrentUser}
        showAuthModal={showAuthModal}
        onCloseAuth={() => setShowAuthModal(false)}
        onCreateOrLogin={handleCreateOrLogin}
      />
    </BrowserRouter>
  );
};

export default App;
