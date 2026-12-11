import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BadgeCheck,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Eye,
  Heart,
  MessageCircle,
  Radio,
  Send,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api, formatMoney } from '../lib/api';
import { FeedComment, FeedItem, User } from '../types';

const FEED_CATEGORIES = ['For You', 'Live Now', 'Trading Cards', 'Sneakers', 'Vintage', 'Collectibles'];

interface FeedPageProps {
  currentUser: User | null;
  onRequireAuth: () => void;
  onCartUpdated: () => void;
}

export const FeedPage: React.FC<FeedPageProps> = ({
  currentUser,
  onRequireAuth,
  onCartUpdated,
}) => {
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());

  const [category, setCategory] = useState('For You');
  const [items, setItems] = useState<FeedItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [legacyNotice, setLegacyNotice] = useState(false);
  const [muted, setMuted] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Comments Drawer
  const [commentTargetId, setCommentTargetId] = useState<string | null>(null);
  const [comments, setComments] = useState<FeedComment[]>([]);
  const [commentText, setCommentText] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2400);
  };

  const loadFeed = useCallback(async () => {
    setLoading(true);
    setFeedError(null);
    setLegacyNotice(false);
    try {
      const data = await api.getFeed({ category });
      setItems(data);
      setActiveIndex(0);
      if (containerRef.current) containerRef.current.scrollTop = 0;
    } catch (err) {
      // Fallback to /api/shows if connected to an older backend without /api/feed
      try {
        const apiCat = category === 'For You' || category === 'Live Now' ? 'All' : category;
        const shows = await api.getShows(apiCat);
        const mapped: FeedItem[] = shows
          .filter((s) => (category === 'Live Now' ? s.status === 'live' : true))
          .map((s) => ({
            id: `feed-show-${s.id}`,
            kind: 'show',
            targetId: s.id,
            showId: s.id,
            sellerId: s.sellerId,
            sellerName: s.sellerName,
            sellerAvatarColor: '#ff245b',
            title: s.title,
            description: s.description,
            category: s.category,
            imageUrl: s.thumbnailUrl,
            videoUrl: s.videoUrl || '',
            priceCents: s.activeAuction?.currentBidCents ?? 100,
            isLive: s.status === 'live',
            showStatus: s.status,
            viewerCount: s.viewerCount,
            likeCount: 0,
            commentCount: 0,
            likedByMe: false,
            wishlistedByMe: false,
            followingSeller: false,
            activeAuction: s.activeAuction ?? null,
          }));
        setItems(mapped);
        setLegacyNotice(true);
      } catch {
        setItems([]);
        setFeedError(err instanceof Error ? err.message : 'Unable to reach SHOPON backend.');
      }
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  // Auto-play active slide video & pause all inactive videos
  useEffect(() => {
    items.forEach((item, idx) => {
      const vid = videoRefs.current.get(item.id);
      if (!vid) return;
      if (idx === activeIndex) {
        vid.muted = muted;
        vid.play().catch(() => {});
      } else {
        vid.pause();
      }
    });
  }, [activeIndex, items, muted]);

  // Track which vertical slide is visible via IntersectionObserver
  useEffect(() => {
    const root = containerRef.current;
    if (!root || items.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const idx = Number((entry.target as HTMLElement).dataset.index);
            if (!Number.isNaN(idx)) setActiveIndex(idx);
          }
        }
      },
      { root, threshold: 0.65 },
    );

    const slides = root.querySelectorAll('.reel-slide');
    slides.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [items]);

  const scrollToSlide = (idx: number) => {
    const root = containerRef.current;
    if (!root) return;
    const bounded = Math.max(0, Math.min(items.length - 1, idx));
    const slide = root.querySelectorAll('.reel-slide')[bounded] as HTMLElement | undefined;
    slide?.scrollIntoView({ behavior: 'smooth' });
  };

  // Keyboard Up / Down navigation on desktop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (commentTargetId) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToSlide(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToSlide(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex, items.length, commentTargetId]);

  const handleLike = async (item: FeedItem) => {
    if (!currentUser) return onRequireAuth();
    const res = await api.toggleLike(item.targetId);
    setItems((prev) =>
      prev.map((it) =>
        it.id === item.id ? { ...it, likedByMe: res.liked, likeCount: res.likeCount } : it,
      ),
    );
  };

  const handleFollow = async (item: FeedItem) => {
    if (!currentUser) return onRequireAuth();
    if (currentUser.id === item.sellerId) return;
    const res = await api.toggleFollow(item.sellerId);
    setItems((prev) =>
      prev.map((it) =>
        it.sellerId === item.sellerId ? { ...it, followingSeller: res.following } : it,
      ),
    );
    showToast(res.following ? `Following @${item.sellerName}` : `Unfollowed @${item.sellerName}`);
  };

  const handleWishlist = async (item: FeedItem) => {
    if (!currentUser) return onRequireAuth();
    if (!item.productId) return;
    const res = await api.toggleWishlist(item.productId);
    setItems((prev) =>
      prev.map((it) => (it.id === item.id ? { ...it, wishlistedByMe: res.wishlisted } : it)),
    );
    showToast(res.wishlisted ? 'Saved to wishlist' : 'Removed from wishlist');
  };

  const openComments = async (item: FeedItem) => {
    setCommentTargetId(item.targetId);
    const list = await api.getComments(item.targetId);
    setComments(list);
  };

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return onRequireAuth();
    if (!commentTargetId || !commentText.trim()) return;
    const created = await api.addComment(commentTargetId, commentText.trim());
    setComments((prev) => [...prev, created]);
    setItems((prev) =>
      prev.map((it) =>
        it.targetId === commentTargetId ? { ...it, commentCount: it.commentCount + 1 } : it,
      ),
    );
    setCommentText('');
  };

  const handleShare = async (item: FeedItem) => {
    const shareUrl = `${window.location.origin}${item.showId ? `/shows/${item.showId}` : `/products/${item.productId}`}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: item.title, url: shareUrl });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Link copied!');
      }
    } catch {
      showToast('Share ready');
    }
  };

  const handleAddToCart = async (item: FeedItem) => {
    if (!currentUser) return onRequireAuth();
    if (!item.productId) return;
    try {
      await api.addToCart(item.productId, 1);
      onCartUpdated();
      showToast('Added to cart!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add to cart');
    }
  };

  return (
    <div className="reels-shell">
      {/* Floating Category Filter Overlay */}
      <div className="reels-top-overlay">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <img src="/shopon-logo.jpg" alt="SHOPON" style={{ width: 26, height: 26, borderRadius: 7 }} />
            <span style={{ fontWeight: 900, fontSize: '1.05rem', letterSpacing: '-0.02em' }}>SHOPON</span>
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="room-icon-btn"
              onClick={() => setMuted((m) => !m)}
              aria-label="Toggle video sound"
            >
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <button
              type="button"
              className="room-icon-btn"
              onClick={() => navigate('/cart')}
              aria-label="Open Cart"
            >
              <ShoppingCart size={16} />
            </button>
          </div>
        </div>

        <div className="cat-scroll" style={{ padding: 0 }}>
          {FEED_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`cat-chip ${category === cat ? 'active' : ''}`}
              style={{
                background: category === cat ? undefined : 'rgba(18, 20, 27, 0.72)',
                borderColor: 'rgba(255,255,255,0.16)',
                color: '#ffffff',
              }}
              onClick={() => setCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {legacyNotice && (
        <div
          style={{
            position: 'absolute',
            top: 96,
            left: 12,
            right: 12,
            zIndex: 18,
            background: 'rgba(17, 18, 22, 0.88)',
            border: '1px solid rgba(255, 36, 91, 0.5)',
            color: '#ffe4eb',
            fontSize: '0.72rem',
            padding: '6px 10px',
            borderRadius: 10,
            textAlign: 'center',
          }}
        >
          Remote Render backend is still on the old version — push the updated server/ to Render or set your local server URL in Profile.
        </div>
      )}

      {toast && (
        <div
          style={{
            position: 'absolute',
            top: 96,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 20,
            background: 'var(--brand-gradient)',
            color: '#fff',
            fontWeight: 800,
            fontSize: '0.76rem',
            padding: '5px 12px',
            borderRadius: 999,
          }}
        >
          {toast}
        </div>
      )}

      {/* Up / Down Swipe Controls for Desktop Accessibility */}
      {items.length > 1 && (
        <div className="reel-nav-arrows">
          <button
            type="button"
            className="room-icon-btn"
            disabled={activeIndex === 0}
            onClick={() => scrollToSlide(activeIndex - 1)}
            aria-label="Previous stream"
            style={{ width: 30, height: 30, opacity: activeIndex === 0 ? 0.35 : 0.85 }}
          >
            <ChevronUp size={16} />
          </button>
          <button
            type="button"
            className="room-icon-btn"
            disabled={activeIndex >= items.length - 1}
            onClick={() => scrollToSlide(activeIndex + 1)}
            aria-label="Next stream"
            style={{ width: 30, height: 30, opacity: activeIndex >= items.length - 1 ? 0.35 : 0.85 }}
          >
            <ChevronDown size={16} />
          </button>
        </div>
      )}

      {loading ? (
        <div style={{ flex: 1, display: 'grid', placeItems: 'center', color: '#94a3b8' }}>
          Loading live feed...
        </div>
      ) : feedError ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, textAlign: 'center' }}>
          <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>Backend Connection Issue</div>
          <div style={{ fontSize: '0.82rem', color: '#94a3b8' }}>{feedError}</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="wn-btn wn-btn-brand" onClick={loadFeed}>
              Retry
            </button>
            <button type="button" className="wn-btn" onClick={() => navigate('/profile')}>
              Server Settings
            </button>
          </div>
        </div>
      ) : items.length === 0 ? (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, textAlign: 'center' }}>
          <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>No streams or reels in {category}</div>
          <div style={{ fontSize: '0.84rem', color: '#94a3b8' }}>Try switching categories or browse all products in Shop.</div>
          <button type="button" className="wn-btn wn-btn-brand" onClick={() => setCategory('For You')}>
            Show All Feed
          </button>
        </div>
      ) : (
        <div ref={containerRef} className="reels-snap-container">
          {items.map((item, idx) => (
            <section key={item.id} className="reel-slide" data-index={idx}>
              {item.videoUrl ? (
                <video
                  ref={(el) => {
                    if (el) videoRefs.current.set(item.id, el);
                    else videoRefs.current.delete(item.id);
                  }}
                  src={item.videoUrl}
                  poster={item.imageUrl}
                  className="reel-media"
                  loop
                  playsInline
                  muted={muted}
                />
              ) : (
                <img src={item.imageUrl} alt={item.title} className="reel-media" />
              )}

              <div className="reel-scrim" />

              {/* Top-left Status Badge */}
              <div style={{ position: 'absolute', top: 90, left: 12, zIndex: 6, display: 'flex', gap: 6 }}>
                {item.isLive ? (
                  <span className="pill-live" style={{ padding: '4px 10px' }}>
                    <Radio size={11} /> LIVE · <Eye size={11} /> {item.viewerCount}
                  </span>
                ) : (
                  <span className="pill-upcoming" style={{ padding: '4px 10px' }}>
                    {item.kind === 'show' ? 'UPCOMING SHOW' : item.category.toUpperCase()}
                  </span>
                )}
              </div>

              {/* Bottom Overlay: Seller Info + Product Card (left) & Action Rail (right) */}
              <div className="reel-content-bottom">
                <div className="reel-info-col">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Link
                      to={`/sellers/${item.sellerId}`}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 800, fontSize: '0.88rem' }}
                    >
                      <span
                        className="avatar-circle"
                        style={{ width: 28, height: 28, fontSize: '0.75rem', background: item.sellerAvatarColor }}
                      >
                        {item.sellerName[0].toUpperCase()}
                      </span>
                      <span>@{item.sellerName}</span>
                      <BadgeCheck size={14} color="#3b82f6" />
                    </Link>

                    {currentUser?.id !== item.sellerId && (
                      <button
                        type="button"
                        className={`follow-btn ${item.followingSeller ? 'following' : ''}`}
                        onClick={() => handleFollow(item)}
                      >
                        {item.followingSeller ? 'Following' : '+ Follow'}
                      </button>
                    )}
                  </div>

                  <div style={{ fontWeight: 800, fontSize: '0.96rem', lineHeight: 1.25 }}>
                    {item.title}
                  </div>
                  <div style={{ fontSize: '0.76rem', color: '#d1d5db', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {item.description}
                  </div>

                  {/* Interactive Shoppable Strip */}
                  <div className="reel-product-card">
                    <img src={item.imageUrl} alt={item.title} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {item.activeAuction ? item.activeAuction.title : item.title}
                      </div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 900, color: '#ffe600' }}>
                        {item.activeAuction
                          ? `Live Bid ${formatMoney(item.activeAuction.currentBidCents)}`
                          : formatMoney(item.priceCents)}
                      </div>
                    </div>

                    {item.kind === 'show' && item.showId ? (
                      <button
                        type="button"
                        className="wn-btn wn-btn-brand"
                        style={{ padding: '7px 12px', fontSize: '0.74rem', flexShrink: 0 }}
                        onClick={() => navigate(`/shows/${item.showId}`)}
                      >
                        {item.isLive ? 'Join Live' : 'Open Show'}
                      </button>
                    ) : (
                      <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                        <button
                          type="button"
                          className="wn-btn"
                          style={{ padding: '7px 10px', fontSize: '0.72rem', background: 'rgba(255,255,255,0.12)', borderColor: 'rgba(255,255,255,0.2)', color: '#fff' }}
                          onClick={() => navigate(`/products/${item.productId}`)}
                        >
                          View
                        </button>
                        <button
                          type="button"
                          className="wn-btn wn-btn-brand"
                          style={{ padding: '7px 10px', fontSize: '0.72rem' }}
                          onClick={() => handleAddToCart(item)}
                        >
                          <ShoppingBag size={12} />
                          Add
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Vertical Social Action Rail */}
                <div className="right-rail">
                  <button type="button" className="rail-btn" onClick={() => handleLike(item)}>
                    <span className="rail-circle">
                      <Heart
                        size={19}
                        color={item.likedByMe ? '#ff245b' : '#ffffff'}
                        fill={item.likedByMe ? '#ff245b' : 'none'}
                      />
                    </span>
                    <span>{item.likeCount}</span>
                  </button>

                  <button type="button" className="rail-btn" onClick={() => openComments(item)}>
                    <span className="rail-circle">
                      <MessageCircle size={19} />
                    </span>
                    <span>{item.commentCount}</span>
                  </button>

                  {item.productId && (
                    <button type="button" className="rail-btn" onClick={() => handleWishlist(item)}>
                      <span className="rail-circle">
                        <Bookmark
                          size={19}
                          color={item.wishlistedByMe ? '#ffe600' : '#ffffff'}
                          fill={item.wishlistedByMe ? '#ffe600' : 'none'}
                        />
                      </span>
                      <span>Save</span>
                    </button>
                  )}

                  <button type="button" className="rail-btn" onClick={() => handleShare(item)}>
                    <span className="rail-circle">
                      <Share2 size={19} />
                    </span>
                    <span>Share</span>
                  </button>
                </div>
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Comments Drawer */}
      {commentTargetId && (
        <div className="sheet-backdrop" onClick={() => setCommentTargetId(null)}>
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: 800 }}>Comments ({comments.length})</div>
              <button type="button" className="room-icon-btn" style={{ width: 28, height: 28 }} onClick={() => setCommentTargetId(null)}>
                <X size={15} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 260, overflowY: 'auto' }}>
              {comments.length === 0 ? (
                <div style={{ color: '#94a3b8', fontSize: '0.82rem', textAlign: 'center', padding: '16px 0' }}>
                  Be the first to comment!
                </div>
              ) : (
                comments.map((c) => (
                  <div key={c.id} style={{ fontSize: '0.82rem', lineHeight: 1.35 }}>
                    <strong style={{ color: '#fff', marginRight: 6 }}>@{c.username}</strong>
                    <span style={{ color: '#cbd5e1' }}>{c.text}</span>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={submitComment} className="chat-input-pill">
              <input
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={currentUser ? 'Add a comment...' : 'Sign in to comment'}
              />
              <button
                type="submit"
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 999,
                  border: 'none',
                  background: 'var(--brand-gradient)',
                  color: '#fff',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <Send size={13} />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
