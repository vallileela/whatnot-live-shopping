import React, { useEffect, useRef, useState } from 'react';
import { Gift, MessageSquare, Send } from 'lucide-react';
import { ChatMessage, Giveaway, User } from '../types';

interface LiveChatProps {
  messages: ChatMessage[];
  giveaway: Giveaway | null;
  hasEnteredGiveaway: boolean;
  isHost: boolean;
  currentUser: User | null;
  onSendMessage: (text: string) => void;
  onStartGiveaway: (title: string) => void;
  onEnterGiveaway: () => void;
  onDrawGiveaway: () => void;
  onRequireAuth: () => void;
}

export const LiveChat: React.FC<LiveChatProps> = ({
  messages,
  giveaway,
  hasEnteredGiveaway,
  isHost,
  currentUser,
  onSendMessage,
  onStartGiveaway,
  onEnterGiveaway,
  onDrawGiveaway,
  onRequireAuth,
}) => {
  const [text, setText] = useState('');
  const [giveawayTitle, setGiveawayTitle] = useState('Free Holo Pack Giveaway');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setText('');
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
          <MessageSquare size={16} color="#ffe600" />
          Live Chat & Giveaways
        </span>
      </div>

      {/* Giveaway Strip */}
      <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', background: 'rgba(255,230,0,0.04)' }}>
        {giveaway && giveaway.status === 'open' ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <Gift size={14} />
                GIVEAWAY OPEN ({giveaway.entryCount} entered)
              </div>
              <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>{giveaway.title}</div>
            </div>
            {isHost ? (
              <button type="button" className="btn btn-primary" onClick={onDrawGiveaway}>
                Draw Winner
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                disabled={hasEnteredGiveaway}
                onClick={() => (currentUser ? onEnterGiveaway() : onRequireAuth())}
              >
                {hasEnteredGiveaway ? 'Entered ✓' : 'Enter'}
              </button>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            {giveaway?.winnerName ? (
              <div style={{ fontSize: '0.82rem', color: '#6ee7b7', fontWeight: 700 }}>
                Last Winner: @{giveaway.winnerName} ({giveaway.title})
              </div>
            ) : (
              <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>No active giveaway</div>
            )}
            {isHost && (
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  value={giveawayTitle}
                  onChange={(e) => setGiveawayTitle(e.target.value)}
                  style={{
                    width: 145,
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    padding: '4px 8px',
                    color: 'var(--text)',
                    fontSize: '0.78rem',
                  }}
                />
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                  onClick={() => onStartGiveaway(giveawayTitle)}
                >
                  <Gift size={13} />
                  Start
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="chat-messages">
        {messages.map((m) => (
          <div key={m.id} className={`chat-msg ${m.roleBadge === 'system' ? 'system' : ''}`}>
            {m.roleBadge === 'system' ? (
              <span>{m.text}</span>
            ) : (
              <>
                {m.roleBadge === 'host' && <span className="badge-host">Host</span>}
                <strong style={{ color: '#e2e8f0', marginRight: 6 }}>@{m.username}</strong>
                <span style={{ color: '#cbd5e1' }}>{m.text}</span>
              </>
            )}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <form className="chat-form" onSubmit={handleSubmit}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={currentUser ? 'Say something in chat...' : 'Sign in to chat...'}
        />
        <button type="submit" className="btn btn-primary" style={{ padding: '8px 12px' }}>
          <Send size={15} />
        </button>
      </form>
    </div>
  );
};
