import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, MessageCircle, Send } from 'lucide-react';
import { api } from '../lib/api';
import { getSocket } from '../lib/socket';
import { DirectMessage, NotificationItem, User } from '../types';

export const NotificationsPage: React.FC<{
  currentUser: User | null;
  onRequireAuth: () => void;
  onNotificationsRead: () => void;
}> = ({ currentUser, onRequireAuth, onNotificationsRead }) => {
  const [tab, setTab] = useState<'notifications' | 'messages'>('notifications');
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [unreadMsgs, setUnreadMsgs] = useState(0);
  const [replyTargetId, setReplyTargetId] = useState('');
  const [replyText, setReplyText] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const [notifs, dmRes] = await Promise.all([
        api.getNotifications(),
        api.getDirectMessages().catch(() => ({ messages: [] as DirectMessage[], unreadCount: 0 })),
      ]);
      setItems(notifs);
      setMessages(dmRes.messages);
      setUnreadMsgs(dmRes.unreadCount);
      if (!replyTargetId && dmRes.messages.length > 0) {
        const last = dmRes.messages[dmRes.messages.length - 1];
        setReplyTargetId(last.senderId === currentUser.id ? last.receiverId : last.senderId);
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser, replyTargetId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const socket = getSocket();
    const onDm = (dm: DirectMessage) => {
      setMessages((prev) => (prev.some((m) => m.id === dm.id) ? prev : [...prev, dm]));
      if (dm.receiverId === currentUser?.id) {
        setUnreadMsgs((n) => n + 1);
      }
    };
    socket.on('dm:new', onDm);
    return () => {
      socket.off('dm:new', onDm);
    };
  }, [currentUser?.id]);

  if (!currentUser) {
    return (
      <div className="mobile-feed-body">
        <div className="wn-card-light">
          <h3 style={{ margin: 0 }}>Activity & Messages</h3>
          <button type="button" className="wn-btn wn-btn-brand" onClick={onRequireAuth}>
            Sign In
          </button>
        </div>
      </div>
    );
  }

  const markAll = async () => {
    await api.readAllNotifications();
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    onNotificationsRead();
  };

  const openMessagesTab = async () => {
    setTab('messages');
    if (unreadMsgs > 0) {
      await api.markDirectMessagesRead();
      setUnreadMsgs(0);
      setMessages((prev) => prev.map((m) => ({ ...m, isRead: true })));
      onNotificationsRead();
    }
  };

  const partners = Array.from(
    messages.reduce((map, m) => {
      const peerId = m.senderId === currentUser.id ? m.receiverId : m.senderId;
      const peerUsername = m.senderId === currentUser.id ? m.receiverUsername : m.senderUsername;
      if (!map.has(peerId)) map.set(peerId, peerUsername || peerId);
      return map;
    }, new Map<string, string>()),
  );

  const visibleMsgs = replyTargetId
    ? messages.filter((m) => m.senderId === replyTargetId || m.receiverId === replyTargetId)
    : messages;

  return (
    <div className="mobile-feed-body">
      <div className="section-heading">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Bell size={16} color="#ff245b" />
          Activity Center
        </span>
        {tab === 'notifications' && items.some((i) => !i.isRead) && (
          <button type="button" className="wn-btn" style={{ padding: '4px 10px', fontSize: '0.72rem' }} onClick={markAll}>
            <CheckCheck size={13} />
            Mark all read
          </button>
        )}
      </div>

      <div className="cat-scroll" style={{ padding: 0 }}>
        <button
          type="button"
          className={`cat-chip ${tab === 'notifications' ? 'active' : ''}`}
          onClick={() => setTab('notifications')}
        >
          Notifications ({items.filter((n) => !n.isRead).length})
        </button>
        <button
          type="button"
          className={`cat-chip ${tab === 'messages' ? 'active' : ''}`}
          onClick={() => void openMessagesTab()}
        >
          Messages {unreadMsgs > 0 ? `(${unreadMsgs} new)` : `(${messages.length})`}
        </button>
      </div>

      {loading ? (
        <div style={{ color: 'var(--muted-light)' }}>Loading...</div>
      ) : tab === 'notifications' ? (
        items.length === 0 ? (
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
        )
      ) : (
        <div className="wn-card-light" style={{ gap: 10 }}>
          <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
            <MessageCircle size={15} color="#ff245b" /> Direct Buyer-Seller Messages
          </div>

          {partners.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {partners.map(([pid, uname]) => (
                <button
                  key={pid}
                  type="button"
                  className={`cat-chip ${replyTargetId === pid ? 'active' : ''}`}
                  onClick={() => setReplyTargetId(pid)}
                >
                  @{uname}
                </button>
              ))}
            </div>
          )}

          {visibleMsgs.length === 0 ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--muted-light)' }}>
              No direct messages yet. Visit any product or seller profile to send a direct message.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 320, overflowY: 'auto' }}>
              {visibleMsgs.map((m) => {
                const mine = m.senderId === currentUser.id;
                return (
                  <div
                    key={m.id}
                    style={{
                      alignSelf: mine ? 'flex-end' : 'flex-start',
                      maxWidth: '84%',
                      background: mine ? '#18181b' : '#f3f4f6',
                      color: mine ? '#ffffff' : '#111216',
                      borderRadius: 12,
                      padding: '8px 10px',
                      fontSize: '0.8rem',
                    }}
                  >
                    <div style={{ fontSize: '0.68rem', opacity: 0.72, marginBottom: 2 }}>
                      @{m.senderUsername} · {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      {m.productTitle ? ` · Re: ${m.productTitle}` : ''}
                    </div>
                    <div>{m.text}</div>
                  </div>
                );
              })}
            </div>
          )}

          {replyTargetId && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!replyText.trim()) return;
                const sent = await api.sendDirectMessage(replyTargetId, replyText.trim());
                setMessages((prev) => (prev.some((x) => x.id === sent.id) ? prev : [...prev, sent]));
                setReplyText('');
              }}
              style={{ display: 'flex', gap: 6 }}
            >
              <input
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a reply..."
                style={{ flex: 1, background: 'var(--surface-light)', border: '1px solid var(--border-light)', borderRadius: 10, padding: '8px 10px', fontSize: '16px' }}
              />
              <button type="submit" className="wn-btn wn-btn-brand">
                <Send size={13} /> Send
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
