import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  BadgeCheck,
  Bot,
  Camera,
  Eye,
  Flame,
  Gavel,
  Gift,
  Mic,
  MicOff,
  Play,
  Radio,
  RefreshCw,
  Send,
  ShoppingBag,
  SwitchCamera,
  VideoOff,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { api, computeClockOffsetMs, formatAuctionCountdown, formatMoney } from '../lib/api';
import { useBackOverlay } from '../lib/backNav';
import { getSocket } from '../lib/socket';
import {
  ChatMessage,
  Giveaway,
  Listing,
  Order,
  PublicAuctionState,
  Show,
  User,
} from '../types';
import {
  LiveVideoHandle,
  LiveVideoStage,
  StreamStatusSnapshot,
} from '../components/LiveVideoStage';
import { SwipeToBid } from '../components/SwipeToBid';
import { StoreSheet } from '../components/StoreSheet';

interface ShowRoomPageProps {
  currentUser: User | null;
  onRefreshUser: () => void;
  onRequireAuth: () => void;
}

export const ShowRoomPage: React.FC<ShowRoomPageProps> = ({
  currentUser,
  onRefreshUser,
  onRequireAuth,
}) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const socket = useMemo(() => getSocket(), []);
  const videoRef = useRef<LiveVideoHandle | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const [show, setShow] = useState<Show | null>(null);
  const [hostInfo, setHostInfo] = useState<{ avgRating: number | null; reviewCount: number; isVerified: boolean }>({
    avgRating: null,
    reviewCount: 0,
    isVerified: false,
  });
  const [listings, setListings] = useState<Listing[]>([]);
  const [auction, setAuction] = useState<PublicAuctionState | null>(null);
  const [pinnedListingId, setPinnedListingId] = useState<string | null>(null);
  const [giveaway, setGiveaway] = useState<Giveaway | null>(null);
  const [hasEnteredGiveaway, setHasEnteredGiveaway] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [viewerCount, setViewerCount] = useState(0);
  const [hostOnline, setHostOnline] = useState(false);
  const [streamStatus, setStreamStatus] = useState<StreamStatusSnapshot>({
    mode: 'off',
    connStatus: 'idle',
    viewerHasVideo: false,
    micMuted: false,
    facingMode: 'user',
    audioBlocked: false,
    errorMessage: null,
  });
  const [muted, setMuted] = useState(false);
  const [following, setFollowing] = useState(false);
  const [chatText, setChatText] = useState('');
  const [askQuestion, setAskQuestion] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [showStore, setShowStore] = useState(false);
  const [showMaxBidSheet, setShowMaxBidSheet] = useState(false);
  const [customBidDollars, setCustomBidDollars] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useBackOverlay(showStore, () => setShowStore(false));
  useBackOverlay(showMaxBidSheet, () => setShowMaxBidSheet(false));
  useBackOverlay(streamStatus.mode === 'preview', () => {
    void videoRef.current?.stopStream();
  });

  const flashToast = (msg: string, ms = 2800) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), ms);
  };

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 200);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    api
      .getShow(id)
      .then((data) => {
        if (cancelled) return;
        setShow(data);
        setListings(data.listings);
        setAuction(data.activeAuction ?? null);
        if (data.activeAuction?.serverNow) {
          setClockOffsetMs(computeClockOffsetMs(data.activeAuction.serverNow));
        }
        setNowMs(Date.now());
        setViewerCount(data.viewerCount);
        api
          .getSellerProfile(data.sellerId)
          .then((sp) => {
            if (!cancelled) {
              setHostInfo({
                avgRating: sp.avgRating,
                reviewCount: sp.reviewCount,
                isVerified: Boolean(sp.seller.isVerified),
              });
            }
          })
          .catch(() => {});
      })
      .catch(() => {
        if (!cancelled) setShow(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (!id) return;
    socket.emit('show:join', { showId: id, userId: currentUser?.id });

    const onState = (payload: {
      showId: string;
      viewerCount: number;
      auction: PublicAuctionState | null;
      giveaway: Giveaway | null;
      hasEnteredGiveaway: boolean;
      pinnedListingId: string | null;
      listings: Listing[];
      chat: ChatMessage[];
      hostOnline: boolean;
    }) => {
      if (payload.showId !== id) return;
      setViewerCount(payload.viewerCount);
      setAuction(payload.auction);
      if (payload.auction?.serverNow) {
        setClockOffsetMs(computeClockOffsetMs(payload.auction.serverNow));
      }
      setNowMs(Date.now());
      setGiveaway(payload.giveaway);
      setHasEnteredGiveaway(payload.hasEnteredGiveaway);
      setPinnedListingId(payload.pinnedListingId);
      setListings(payload.listings);
      setMessages(payload.chat);
      setHostOnline(payload.hostOnline);
    };

    const onViewerCount = (payload: { showId: string; viewerCount: number }) => {
      if (payload.showId === id) setViewerCount(payload.viewerCount);
    };

    const onShowStatus = (updatedShow: Show) => {
      if (updatedShow.id === id) setShow(updatedShow);
    };

    const onAuctionStarted = (a: PublicAuctionState) => {
      if (a.showId === id) {
        setAuction(a);
        if (a.serverNow) setClockOffsetMs(computeClockOffsetMs(a.serverNow));
        setNowMs(Date.now());
        setShow((prev) => (prev ? { ...prev, status: 'live' } : prev));
      }
    };

    const onAuctionUpdated = (payload: { auction: PublicAuctionState; extended: boolean }) => {
      if (payload.auction.showId === id) {
        setAuction(payload.auction);
        if (payload.auction.serverNow) setClockOffsetMs(computeClockOffsetMs(payload.auction.serverNow));
        setNowMs(Date.now());
        if (payload.extended) flashToast('Anti-snipe! +5s added');
      }
    };

    const onAuctionEnded = (payload: { auction: PublicAuctionState; order: Order | null }) => {
      if (payload.auction.showId === id) {
        setAuction(payload.auction);
        if (payload.auction.serverNow) setClockOffsetMs(computeClockOffsetMs(payload.auction.serverNow));
        setNowMs(Date.now());
        if (payload.order) {
          onRefreshUser();
          if (currentUser && payload.order.buyerId === currentUser.id) {
            flashToast(`You won "${payload.order.listingTitle}" for ${formatMoney(payload.order.amountCents)}!`, 4200);
          }
        }
      }
    };

    const onListingsUpdated = (updated: Listing[]) => setListings(updated);
    const onListingPinned = (p: { pinnedListingId: string | null }) => setPinnedListingId(p.pinnedListingId);
    const onBinPurchased = (p: { order: Order }) => {
      onRefreshUser();
      if (currentUser && p.order.buyerId === currentUser.id) {
        flashToast(`Bought "${p.order.listingTitle}"!`);
      }
    };
    const onGiveawayUpdated = (g: Giveaway) => {
      if (g.showId === id) {
        setGiveaway(g);
        if (g.status === 'drawn') setHasEnteredGiveaway(false);
      }
    };
    const onChatMessage = (msg: ChatMessage) => {
      if (msg.showId === id) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev.slice(-120), msg]));
      }
    };
    const onHostOnline = (p: { showId: string }) => p.showId === id && setHostOnline(true);
    const onHostOffline = (p: { showId: string }) => p.showId === id && setHostOnline(false);

    socket.on('show:state', onState);
    socket.on('show:viewerCount', onViewerCount);
    socket.on('show:status', onShowStatus);
    socket.on('auction:started', onAuctionStarted);
    socket.on('auction:updated', onAuctionUpdated);
    socket.on('auction:ended', onAuctionEnded);
    socket.on('listings:updated', onListingsUpdated);
    socket.on('listing:pinned', onListingPinned);
    socket.on('bin:purchased', onBinPurchased);
    socket.on('giveaway:updated', onGiveawayUpdated);
    socket.on('chat:message', onChatMessage);
    socket.on('rtc:host-online', onHostOnline);
    socket.on('rtc:host-offline', onHostOffline);

    return () => {
      socket.emit('show:leave', { showId: id });
      socket.off('show:state', onState);
      socket.off('show:viewerCount', onViewerCount);
      socket.off('show:status', onShowStatus);
      socket.off('auction:started', onAuctionStarted);
      socket.off('auction:updated', onAuctionUpdated);
      socket.off('auction:ended', onAuctionEnded);
      socket.off('listings:updated', onListingsUpdated);
      socket.off('listing:pinned', onListingPinned);
      socket.off('bin:purchased', onBinPurchased);
      socket.off('giveaway:updated', onGiveawayUpdated);
      socket.off('chat:message', onChatMessage);
      socket.off('rtc:host-online', onHostOnline);
      socket.off('rtc:host-offline', onHostOffline);
    };
  }, [currentUser?.id, id, socket]);

  if (loading) {
    return (
      <div className="live-room-root" style={{ alignItems: 'center', justifyContent: 'center' }}>
        Loading show...
      </div>
    );
  }

  if (!show) {
    return (
      <div className="live-room-root" style={{ alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <div>Show not found.</div>
        <button type="button" className="wn-btn wn-btn-yellow" onClick={() => navigate('/')}>
          Back Home
        </button>
      </div>
    );
  }

  const isHost = Boolean(currentUser && currentUser.id === show.sellerId);
  const { remainingSec, label: countdownLabel } = auction && auction.status === 'live'
    ? formatAuctionCountdown(auction.endsAt, nowMs, clockOffsetMs)
    : { remainingSec: 0, label: '00:00' };
  const isWinning = Boolean(currentUser && auction?.highBidderId === currentUser.id);
  const queuedAuctions = listings.filter((l) => l.saleType === 'auction' && l.status === 'queued');
  const nextQueuedAuction = queuedAuctions[0] ?? null;
  const pinnedListing = listings.find((l) => l.id === pinnedListingId) ?? null;

  const handleStartAuction = (listingId: string) => {
    if (!currentUser) return onRequireAuth();
    socket.emit(
      'auction:start',
      { showId: show.id, listingId, userId: currentUser.id },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok && res.error) flashToast(res.error);
      },
    );
  };

  const handlePlaceBid = (maxBidCents: number): Promise<void> => {
    if (!currentUser) {
      onRequireAuth();
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      socket.emit(
        'auction:bid',
        { showId: show.id, userId: currentUser.id, maxBidCents },
        (res: { ok: boolean; error?: string }) => {
          if (!res.ok) flashToast(res.error || 'Bid rejected');
          resolve();
        },
      );
    });
  };

  const handleBuyNow = (listingId: string): Promise<void> => {
    if (!currentUser) {
      onRequireAuth();
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      socket.emit(
        'bin:buy',
        { showId: show.id, listingId, userId: currentUser.id },
        (res: { ok: boolean; error?: string }) => {
          if (res.ok) onRefreshUser();
          else flashToast(res.error || 'Purchase failed');
          resolve();
        },
      );
    });
  };

  const handleSimulateBotBid = () => {
    socket.emit(
      'demo:simulate-bid',
      { showId: show.id, excludeUserId: currentUser?.id },
      (res: { ok: boolean; error?: string }) => {
        if (!res.ok && res.error) flashToast(res.error);
      },
    );
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return onRequireAuth();
    const trimmed = chatText.trim();
    if (!trimmed || sendingChat) return;
    if (!socket.connected) {
      flashToast('Reconnecting to live chat...');
      socket.connect();
      return;
    }
    setSendingChat(true);
    socket.emit(
      'chat:send',
      { showId: show.id, userId: currentUser.id, text: trimmed, isQuestion: askQuestion },
      (res?: { ok: boolean; error?: string; message?: ChatMessage }) => {
        setSendingChat(false);
        if (res && !res.ok) {
          flashToast(res.error || 'Could not send message');
          return;
        }
        setChatText('');
        setAskQuestion(false);
        if (res?.message) {
          setMessages((prev) =>
            prev.some((m) => m.id === res.message!.id) ? prev : [...prev.slice(-120), res.message!],
          );
        }
      },
    );
  };

  const handleGiveawayClick = () => {
    if (!currentUser) return onRequireAuth();
    if (isHost) {
      if (giveaway?.status === 'open') {
        socket.emit('giveaway:draw', { showId: show.id, userId: currentUser.id });
      } else {
        socket.emit('giveaway:start', {
          showId: show.id,
          userId: currentUser.id,
          title: 'Follower Pack Giveaway',
        });
      }
    } else if (giveaway?.status === 'open' && !hasEnteredGiveaway) {
      socket.emit(
        'giveaway:enter',
        { showId: show.id, userId: currentUser.id },
        (res: { ok: boolean }) => {
          if (res.ok) setHasEnteredGiveaway(true);
        },
      );
    }
  };

  return (
    <div className="live-room-root">
      <LiveVideoStage
        ref={videoRef}
        show={show}
        isHost={isHost}
        hostOnline={hostOnline}
        muted={muted}
        socket={socket}
        onStatusChange={setStreamStatus}
        onError={(m) => flashToast(m, 3800)}
      />
      <div className="live-room-scrim" />

      {/* Top Overlay */}
      <div className="room-top-bar">
        <div className="host-pill">
          <span
            className="avatar-circle"
            style={{ width: 28, height: 28, fontSize: '0.75rem', background: '#f59e0b' }}
          >
            {show.sellerName[0].toUpperCase()}
          </span>
          <div style={{ lineHeight: 1.15 }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 3 }}>
              {show.sellerName}
              {hostInfo.isVerified && <BadgeCheck size={12} color="#3b82f6" />}
            </div>
            <div style={{ fontSize: '0.64rem', color: '#cbd5e1' }}>
              {hostInfo.avgRating !== null ? `${hostInfo.avgRating.toFixed(1)} ★ (${hostInfo.reviewCount})` : 'Seller'} · {show.category}
            </div>
          </div>
          {!isHost && (
            <button
              type="button"
              className={`follow-btn ${following ? 'following' : ''}`}
              onClick={async () => {
                if (!currentUser) return onRequireAuth();
                const res = await api.toggleFollow(show.sellerId);
                setFollowing(res.following);
              }}
            >
              {following ? 'Following' : 'Follow'}
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="pill-live" style={{ padding: '5px 9px', fontSize: '0.72rem' }}>
            ●{' '}
            {streamStatus.connStatus === 'reconnecting'
              ? 'RECONNECTING'
              : streamStatus.mode === 'live' || streamStatus.viewerHasVideo
              ? 'LIVE CAM'
              : streamStatus.mode === 'preview'
              ? 'CAM PREVIEW'
              : show.status === 'live'
              ? 'LIVE'
              : 'PREVIEW'}{' '}
            · <Eye size={11} /> {viewerCount}
          </span>
          <button
            type="button"
            className="room-icon-btn"
            onClick={() => navigate('/')}
            aria-label="Leave show"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Live Video Stream Controls & Status Bar (Seller Go Live / Camera Preview / Viewer Connection State) */}
      {isHost && streamStatus.mode === 'off' && (
        <div
          style={{
            position: 'relative',
            zIndex: 7,
            margin: '6px 12px 0',
            padding: '10px 12px',
            borderRadius: 14,
            background: 'rgba(15, 17, 23, 0.84)',
            backdropFilter: 'blur(10px)',
            border: '1px solid rgba(255, 255, 255, 0.16)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 800 }}>Broadcast Your Live Camera</div>
              <div style={{ fontSize: '0.7rem', color: '#cbd5e1' }}>
                Preview camera & mic before streaming to buyers.
              </div>
            </div>
            <button
              type="button"
              className="wn-btn wn-btn-brand"
              onClick={() => {
                void videoRef.current?.openPreview().catch(() => {});
              }}
              style={{ padding: '9px 13px', fontSize: '0.76rem', flexShrink: 0 }}
            >
              <Camera size={15} />
              Go Live with Camera
            </button>
          </div>
          {streamStatus.errorMessage && (
            <div style={{ fontSize: '0.72rem', color: '#fca5a5', lineHeight: 1.35 }}>
              {streamStatus.errorMessage}
            </div>
          )}
        </div>
      )}

      {isHost && streamStatus.mode === 'preview' && (
        <div
          style={{
            position: 'relative',
            zIndex: 7,
            margin: '6px 12px 0',
            padding: '10px 12px',
            borderRadius: 14,
            background: 'rgba(15, 17, 23, 0.88)',
            backdropFilter: 'blur(10px)',
            border: '1px solid rgba(255, 230, 0, 0.45)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#ffe600' }}>
              CAMERA PREVIEW — NOT BROADCASTING YET
            </span>
            <button
              type="button"
              className="wn-btn"
              onClick={() => {
                void videoRef.current?.stopStream();
              }}
              style={{
                padding: '4px 10px',
                fontSize: '0.7rem',
                background: 'rgba(255,255,255,0.1)',
                color: '#fff',
                borderColor: 'rgba(255,255,255,0.2)',
              }}
            >
              Cancel
            </button>
          </div>
          {streamStatus.errorMessage && (
            <div style={{ fontSize: '0.72rem', color: '#fca5a5' }}>{streamStatus.errorMessage}</div>
          )}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button
              type="button"
              className="wn-btn"
              onClick={() => {
                void videoRef.current?.toggleMic();
              }}
              style={{
                padding: '8px 10px',
                fontSize: '0.74rem',
                background: 'rgba(255,255,255,0.12)',
                color: '#fff',
                borderColor: 'rgba(255,255,255,0.2)',
              }}
            >
              {streamStatus.micMuted ? <MicOff size={14} color="#fca5a5" /> : <Mic size={14} />}
              {streamStatus.micMuted ? 'Mic Off' : 'Mic On'}
            </button>
            <button
              type="button"
              className="wn-btn"
              onClick={() => {
                void videoRef.current?.switchCamera();
              }}
              style={{
                padding: '8px 10px',
                fontSize: '0.74rem',
                background: 'rgba(255,255,255,0.12)',
                color: '#fff',
                borderColor: 'rgba(255,255,255,0.2)',
              }}
            >
              <SwitchCamera size={14} />
              Flip
            </button>
            <button
              type="button"
              className="wn-btn wn-btn-brand"
              disabled={streamStatus.connStatus === 'connecting'}
              onClick={() => {
                void videoRef.current?.startBroadcast();
              }}
              style={{ flex: 1, padding: '9px 12px', fontSize: '0.76rem' }}
            >
              <Radio size={14} />
              {streamStatus.connStatus === 'connecting' ? 'Starting Live...' : 'Start Live Video'}
            </button>
          </div>
        </div>
      )}

      {!isHost && !streamStatus.viewerHasVideo && (
        <div
          style={{
            position: 'relative',
            zIndex: 7,
            margin: '6px auto 0',
            maxWidth: 'calc(100% - 24px)',
            padding: '7px 12px',
            borderRadius: 999,
            background: 'rgba(15, 17, 23, 0.8)',
            border: '1px solid rgba(255,255,255,0.18)',
            fontSize: '0.74rem',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <span>
            {streamStatus.connStatus === 'connecting'
              ? 'Connecting to live stream...'
              : streamStatus.connStatus === 'reconnecting'
              ? 'Reconnecting to live stream...'
              : streamStatus.connStatus === 'error'
              ? streamStatus.errorMessage || 'Live stream connection failed.'
              : `Waiting for @${show.sellerName} to go live with camera...`}
          </span>
          {streamStatus.connStatus === 'error' && (
            <button
              type="button"
              className="wn-btn wn-btn-brand"
              onClick={() => videoRef.current?.retryViewerConnect()}
              style={{ padding: '4px 9px', fontSize: '0.68rem' }}
            >
              <RefreshCw size={11} />
              Retry
            </button>
          )}
        </div>
      )}

      {/* Giveaway Pill */}
      {(giveaway || isHost) && (
        <button type="button" className="giveaway-pill" onClick={handleGiveawayClick}>
          <Gift size={13} color="#ffe600" />
          {giveaway?.status === 'open' ? (
            isHost ? (
              <span>Giveaway ({giveaway.entryCount}) · Tap to Draw Winner</span>
            ) : hasEnteredGiveaway ? (
              <span>Entered Giveaway ✓ ({giveaway.entryCount})</span>
            ) : (
              <span>{giveaway.title} · Tap to Enter ({giveaway.entryCount})</span>
            )
          ) : giveaway?.winnerName ? (
            <span>Winner: @{giveaway.winnerName} · {isHost ? 'Tap for New Giveaway' : 'Congrats!'}</span>
          ) : (
            <span>Start Giveaway</span>
          )}
        </button>
      )}

      {toast && (
        <div
          style={{
            position: 'relative',
            zIndex: 8,
            margin: '8px auto 0',
            background: 'var(--brand-gradient)',
            color: '#ffffff',
            fontWeight: 800,
            fontSize: '0.76rem',
            padding: '5px 12px',
            borderRadius: 999,
          }}
        >
          {toast}
        </div>
      )}

      {/* Middle Live Buyer-Seller Chat + Right Action Rail */}
      <div className="room-middle-stage">
        <div className="chat-overlay-col" role="region" aria-label="Live Show Chat">
          <div ref={chatScrollRef} className="chat-scroll-mask">
            {messages.length === 0 ? (
              <div className="chat-bubble" style={{ opacity: 0.78 }}>
                No messages yet — say hello to @{show.sellerName}!
              </div>
            ) : (
              messages.map((m) => {
                const isMine = Boolean(currentUser && m.userId === currentUser.id);
                const bubbleClass =
                  m.roleBadge === 'system'
                    ? 'chat-bubble system'
                    : `chat-bubble${isMine ? ' mine' : ''}${m.roleBadge === 'host' ? ' host' : ''}`;
                return (
                  <div key={m.id} className={bubbleClass}>
                    {m.roleBadge === 'system' ? (
                      <span>{m.text}</span>
                    ) : (
                      <>
                        <div className="chat-bubble-meta">
                          {m.roleBadge === 'host' && (
                            <span
                              style={{
                                background: 'var(--brand-gradient)',
                                color: '#ffffff',
                                fontSize: '0.58rem',
                                fontWeight: 900,
                                padding: '1px 5px',
                                borderRadius: 4,
                              }}
                            >
                              HOST
                            </span>
                          )}
                          {m.isQuestion && (
                            <span
                              style={{
                                background: '#ffe600',
                                color: '#141418',
                                fontSize: '0.58rem',
                                fontWeight: 900,
                                padding: '1px 5px',
                                borderRadius: 4,
                              }}
                            >
                              QUESTION
                            </span>
                          )}
                          <strong style={{ color: isMine ? '#ffe600' : '#e2e8f0', fontSize: '0.73rem' }}>
                            @{m.username}
                          </strong>
                          {m.createdAt > 0 && (
                            <span style={{ fontSize: '0.62rem', color: 'rgba(226,232,240,0.62)' }}>
                              {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          )}
                        </div>
                        <div>{m.text}</div>
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <form className="chat-input-pill" onSubmit={handleSendChat}>
            {!isHost && (
              <button
                type="button"
                onClick={() => setAskQuestion((q) => !q)}
                title="Tag as a Question for Host"
                style={{
                  border: 'none',
                  borderRadius: 999,
                  padding: '3px 7px',
                  fontSize: '0.68rem',
                  fontWeight: 900,
                  cursor: 'pointer',
                  background: askQuestion ? '#ffe600' : 'rgba(255,255,255,0.14)',
                  color: askQuestion ? '#141418' : '#e2e8f0',
                  flexShrink: 0,
                }}
              >
                ?
              </button>
            )}
            <input
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder={
                !currentUser
                  ? 'Sign in to chat'
                  : askQuestion
                  ? `Ask @${show.sellerName} a question...`
                  : 'Message seller or buyers...'
              }
              maxLength={400}
              aria-label="Live chat message"
            />
            <button
              type="submit"
              className="chat-send-btn"
              disabled={sendingChat || (Boolean(currentUser) && !chatText.trim())}
              aria-label="Send chat message"
            >
              <Send size={14} />
            </button>
          </form>
        </div>

        {/* Right Floating Action Rail */}
        <div className="right-rail">
          <button type="button" className="rail-btn" onClick={() => setShowStore(true)}>
            <span className="rail-circle">
              <ShoppingBag size={18} />
            </span>
            <span className="rail-badge">{listings.filter((l) => l.status !== 'sold').length}</span>
            <span>Shop</span>
          </button>

          {!isHost && auction?.status === 'live' && (
            <button type="button" className="rail-btn" onClick={() => setShowMaxBidSheet(true)}>
              <span className="rail-circle">
                <Gavel size={18} color="#ffe600" />
              </span>
              <span>Max Bid</span>
            </button>
          )}

          {auction?.status === 'live' && (
            <button
              type="button"
              className="rail-btn"
              onClick={handleSimulateBotBid}
              title="Trigger a simulated competitor bid for demo testing"
            >
              <span className="rail-circle">
                <Bot size={18} color="#93c5fd" />
              </span>
              <span>Sim Bid</span>
            </button>
          )}

          <button
            type="button"
            className="rail-btn"
            onClick={() => {
              setMuted((m) => !m);
              void videoRef.current?.unlockAudio();
            }}
          >
            <span className="rail-circle">
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </span>
            <span>{muted ? 'Muted' : 'Sound'}</span>
          </button>

          {isHost && (
            <>
              <button
                type="button"
                className="rail-btn"
                onClick={() => {
                  if (streamStatus.mode === 'off') {
                    void videoRef.current?.openPreview().catch(() => {});
                  } else {
                    void videoRef.current?.stopStream();
                  }
                }}
              >
                <span
                  className="rail-circle"
                  style={{
                    borderColor: streamStatus.mode !== 'off' ? '#ef4444' : undefined,
                    background: streamStatus.mode !== 'off' ? 'rgba(239,68,68,0.28)' : undefined,
                  }}
                >
                  {streamStatus.mode === 'live' ? (
                    <VideoOff size={18} color="#fca5a5" />
                  ) : (
                    <Camera size={18} color={streamStatus.mode === 'preview' ? '#ffe600' : '#ffffff'} />
                  )}
                </span>
                <span>{streamStatus.mode === 'off' ? 'Go Live' : 'Stop Live'}</span>
              </button>
              {streamStatus.mode === 'live' && (
                <>
                  <button
                    type="button"
                    className="rail-btn"
                    onClick={() => {
                      void videoRef.current?.toggleMic();
                    }}
                  >
                    <span className="rail-circle">
                      {streamStatus.micMuted ? <MicOff size={18} color="#fca5a5" /> : <Mic size={18} />}
                    </span>
                    <span>{streamStatus.micMuted ? 'Mic Off' : 'Mic On'}</span>
                  </button>
                  <button
                    type="button"
                    className="rail-btn"
                    onClick={() => {
                      void videoRef.current?.switchCamera();
                    }}
                  >
                    <span className="rail-circle">
                      <SwitchCamera size={18} />
                    </span>
                    <span>Flip</span>
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* Bottom Auction Dock */}
      <div className="auction-dock">
        {auction ? (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0, flex: 1 }}>
                <img
                  src={auction.imageUrl}
                  alt={auction.title}
                  style={{ width: 42, height: 42, borderRadius: 9, objectFit: 'cover', flexShrink: 0 }}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: '0.84rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {auction.title}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>
                      {auction.suddenDeath ? (
                        <>
                          <Zap size={10} style={{ verticalAlign: 'middle' }} /> Sudden Death
                        </>
                      ) : (
                        <>
                          <Flame size={10} style={{ verticalAlign: 'middle' }} /> +5s Anti-Snipe
                        </>
                      )}
                    </span>
                    <span>· $4.99 ship</span>
                  </div>
                </div>
              </div>

              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#ffe600', lineHeight: 1 }}>
                  {formatMoney(auction.currentBidCents)}
                </div>
                {auction.status === 'live' ? (
                  <div
                    style={{
                      fontSize: '0.78rem',
                      fontWeight: 900,
                      fontVariantNumeric: 'tabular-nums',
                      color: remainingSec <= 5 ? '#ff4d5e' : '#ffffff',
                      marginTop: 2,
                    }}
                  >
                    {countdownLabel}
                  </div>
                ) : (
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#16c784' }}>
                    {auction.winnerName ? `SOLD @${auction.winnerName}` : 'UNSOLD'}
                  </div>
                )}
              </div>
            </div>

            {auction.highBidderName && (
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: isWinning ? 'var(--success)' : '#e2e8f0' }}>
                {isWinning ? '★ You are winning!' : `High bidder: @${auction.highBidderName} (${auction.bidCount} bids)`}
              </div>
            )}

            {auction.status === 'live' && !isHost && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <div style={{ flex: 1 }}>
                  <SwipeToBid
                    label={`Slide to Bid ${formatMoney(auction.minNextBidCents)}`}
                    onSwipeSuccess={() => handlePlaceBid(auction.minNextBidCents)}
                  />
                </div>
                <button
                  type="button"
                  className="wn-btn"
                  onClick={() => setShowMaxBidSheet(true)}
                  style={{
                    height: 48,
                    padding: '0 14px',
                    background: 'rgba(255,255,255,0.12)',
                    borderColor: 'rgba(255,255,255,0.18)',
                    color: '#ffffff',
                  }}
                >
                  Custom
                </button>
              </div>
            )}

            {auction.status === 'ended' && isHost && nextQueuedAuction && (
              <button
                type="button"
                className="wn-btn wn-btn-brand"
                style={{ height: 44, width: '100%' }}
                onClick={() => handleStartAuction(nextQueuedAuction.id)}
              >
                <Play size={15} />
                Run Next: {nextQueuedAuction.title}
              </button>
            )}
          </>
        ) : pinnedListing ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.68rem', color: '#ffe600', fontWeight: 800 }}>PINNED BUY IT NOW</div>
              <div style={{ fontWeight: 700, fontSize: '0.84rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {pinnedListing.title}
              </div>
            </div>
            {!isHost && (
              <button
                type="button"
                className="wn-btn wn-btn-brand"
                onClick={() => handleBuyNow(pinnedListing.id)}
                style={{ padding: '9px 14px', flexShrink: 0 }}
              >
                Buy {formatMoney(pinnedListing.priceCents)}
              </button>
            )}
          </div>
        ) : isHost && nextQueuedAuction ? (
          <button
            type="button"
            className="wn-btn wn-btn-brand"
            style={{ height: 44, width: '100%' }}
            onClick={() => handleStartAuction(nextQueuedAuction.id)}
          >
            <Play size={15} />
            Run Auction: {nextQueuedAuction.title}
          </button>
        ) : (
          <div style={{ fontSize: '0.8rem', color: '#94a3b8', textAlign: 'center', padding: '6px 0' }}>
            {isHost
              ? 'Open Shop to queue or run an auction item.'
              : 'Waiting for host to run the next auction · Tap Shop to browse'}
          </div>
        )}
      </div>

      {/* Store Sheet */}
      {showStore && (
        <StoreSheet
          listings={listings}
          pinnedListingId={pinnedListingId}
          hasLiveAuction={auction?.status === 'live'}
          isHost={isHost}
          onStartAuction={handleStartAuction}
          onBuyNow={handleBuyNow}
          onPinListing={(lid) =>
            currentUser && socket.emit('listing:pin', { showId: show.id, listingId: lid, userId: currentUser.id })
          }
          onClose={() => setShowStore(false)}
        />
      )}

      {/* Custom Max Bid Bottom Sheet */}
      {showMaxBidSheet && auction && (
        <div className="sheet-backdrop" onClick={() => setShowMaxBidSheet(false)}>
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <div style={{ fontWeight: 800, fontSize: '1rem' }}>Set Custom Max Bid</div>
            <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
              Proxy bidding auto-bids for you up to your max without revealing it. Minimum:{' '}
              {formatMoney(auction.minNextBidCents)}.
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const cents = Math.round(parseFloat(customBidDollars) * 100);
                if (!Number.isFinite(cents) || cents < auction.minNextBidCents) {
                  flashToast(`Minimum bid is ${formatMoney(auction.minNextBidCents)}`);
                  return;
                }
                await handlePlaceBid(cents);
                setCustomBidDollars('');
                setShowMaxBidSheet(false);
              }}
              style={{ display: 'flex', gap: 8 }}
            >
              <input
                type="number"
                step="1"
                min={Math.ceil(auction.minNextBidCents / 100)}
                value={customBidDollars}
                onChange={(e) => setCustomBidDollars(e.target.value)}
                placeholder={`$${Math.ceil(auction.minNextBidCents / 100)}`}
                style={{
                  flex: 1,
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(255,255,255,0.2)',
                  borderRadius: 12,
                  padding: '10px 12px',
                  color: '#fff',
                }}
                required
              />
              <button type="submit" className="wn-btn wn-btn-brand" style={{ padding: '10px 16px' }}>
                Set Max
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
