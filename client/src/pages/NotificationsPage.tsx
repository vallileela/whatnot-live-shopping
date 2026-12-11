import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { api } from '../lib/api';
import { NotificationItem, User } from '../types';

export const NotificationsPage: React.FC<{
  currentUser: User | null;
  onRequireAuth: () => void;
  onNotificationsRead: () => void;
}> = ({ currentUser, onRequireAuth, onNotificationsRead }) => {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const data = await api.getNotifications();
      setItems(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);

  if (!currentUser) {
    return (
      <div className="mobile-feed-body">
        <div className="wn-card-light">
          <h3 style={{ margin: 0 }}>Notifications</h3>
          <button type="button" className="wn-btn wn-btn-brand" onClick={onRequireAuth}>Sign In</button>
        </div>
      </div>
    );
  }

  const markAll = async () => {
    await api.readAllNotifications();
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    onNotificationsRead();
  };

  return (
    <div className="mobile-feed-body">
      <div className="section-heading">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Bell size={16} color="#ff245b" />
          Notifications
        </span>
        {items.some((i) => !i.isRead) && (
          <button type="button" className="wn-btn" style={{ padding: '4px 10px', fontSize: '0.72rem' }} onClick={markAll}>
            <CheckCheck size={13} />
            Mark all read
          </button>
        )}
      </div>

      {loading ? (
        <div style={{ color: 'var(--muted-light)' }}>Loading...</div>
      ) : items.length === 0 ? (
        <div className="wn-card-light" style={{ fontSize: '0.84rem', color: 'var(--muted-light)' }}>
          No notifications yet.
        </div>
      ) : (
        items.map((n) => (
          <Link
            key={n.id}
            to={n.link}
            className="wn-card-light"
            style={{
              background: n.isRead ? '#ffffff' : '#fff1f5',
              borderColor: n.isRead ? 'var(--border-light)' : 'rgba(255, 36, 91, 0.35)',
              gap: 4,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: '0.86rem' }}>{n.title}</strong>
              {!n.isRead && <span className="tag-pill live">NEW</span>}
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--muted-light)' }}>{n.body}</div>
          </Link>
        ))
      )}
    </div>
  );
};
