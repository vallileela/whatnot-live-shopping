import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Play } from 'lucide-react';
import { api, formatMoney, resolveMediaUrl } from '../lib/api';
import { getSocket } from '../lib/socket';
import { FeedItem, PublicAuctionState, User } from '../types';

const CATEGORY_CARDS = [
  {
    name: 'For You',
    image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=75',
  },
  {
    name: 'Trading Cards',
    image: 'https://images.unsplash.com/photo-1613771404784-3a5686aa2be3?auto=format&fit=crop&w=200&q=75',
  },
  {
    name: 'Sneakers',
    image: 'https://images.unsplash.com/photo-1552346154-21d32810aba3?auto=format&fit=crop&w=200&q=75',
  },
  {
    name: 'Electronics',
    image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=200&q=75',
  },
  {
    name: 'Watches',
    image: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=200&q=75',
  },
  {
    name: 'Fashion',
    image: 'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=200&q=75',
  },
  {
    name: 'Gaming',
    image: 'https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&w=200&q=75',
  },
  {
    name: 'Vintage',
    image: 'https://images.unsplash.com/photo-1523381210434-271e8be1f52b?auto=format&fit=crop&w=200&q=75',
  },
  {
    name: 'Collectibles',
    image: 'https://images.unsplash.com/photo-1566576912321-d58ddd7a6088?auto=format&fit=crop&w=200&q=75',
  },
  {
    name: 'Videos',
    image: 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&w=200&q=75',
  },
];

interface ThumbnailFeedPageProps {
  searchQuery: string;
  currentUser: User | null;
  onRequireAuth: () => void;
  onCartUpdated: () => void;
}

export const ThumbnailFeedPage: React.FC<ThumbnailFeedPageProps> = ({
  searchQuery,
}) => {
  const navigate = useNavigate();
  const socket = useMemo(() => getSocket(), []);
  const [category, setCategory] = useState('For You');
  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(Date.now());

  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getFeed({ category, q: searchQuery });
      setItems(data);
    } catch {
      try {
        const apiCat = category === 'For You' || category === 'Live Now' || category === 'Videos' ? 'All' : category;
        const shows = await api.getShows(apiCat, searchQuery);
        setItems(
          shows.map((s) => ({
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
            videoUrl: s.videoUrl || '/media/show-pokemon-breaks.mp4',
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
          })),
        );
      } catch {
        setItems([]);
      }
    } finally {
      setLoading(false);
    }
  }, [category, searchQuery]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    socket.emit('feed:subscribe');

    const onViewerCount = (p: { showId: string; viewerCount: number }) => {
      setItems((prev) =>
        prev.map((it) => (it.showId === p.showId ? { ...it, viewerCount: p.viewerCount } : it)),
      );
    };

    const onAuction = (p: { showId: string; auction: PublicAuctionState | null }) => {
      setItems((prev) =>
        prev.map((it) =>
          it.showId === p.showId
            ? {
                ...it,
                activeAuction: p.auction,
                priceCents: p.auction ? p.auction.currentBidCents : it.priceCents,
              }
            : it,
        ),
      );
    };

    const onLike = (p: { targetId: string; likeCount: number }) => {
      setItems((prev) =>
        prev.map((it) => (it.targetId === p.targetId ? { ...it, likeCount: p.likeCount } : it)),
      );
    };

    const onRefresh = () => loadFeed();

    socket.on('feed:viewerCount', onViewerCount);
    socket.on('feed:auction', onAuction);
    socket.on('feed:like', onLike);
    socket.on('feed:refresh', onRefresh);

    return () => {
      socket.emit('feed:unsubscribe');
      socket.off('feed:viewerCount', onViewerCount);
      socket.off('feed:auction', onAuction);
      socket.off('feed:like', onLike);
      socket.off('feed:refresh', onRefresh);
    };
  }, [loadFeed, socket]);

  const openInVerticalSwipe = (targetId: string) => {
    const params = new URLSearchParams();
    params.set('start', targetId);
    if (category !== 'For You') params.set('category', category);
    navigate(`/reels?${params.toString()}`);
  };

  return (
    <div>
      {/* Horizontal Story Category Cards (Whatnot Screenshot Layout) */}
      <div className="cat-cards-scroll">
        {CATEGORY_CARDS.map((cat) => (
          <button
            key={cat.name}
            type="button"
            className={`cat-story-card ${category === cat.name ? 'active' : ''}`}
            onClick={() => setCategory(cat.name)}
          >
            <span className="cat-story-label">{cat.name}</span>
            <img src={cat.image} alt={cat.name} className="cat-story-img" loading="lazy" />
          </button>
        ))}
      </div>

      <div className="mobile-feed-body" style={{ paddingTop: 6 }}>
        {loading ? (
          <div style={{ color: 'var(--muted-light)', textAlign: 'center', padding: 28, fontSize: '0.86rem' }}>
            Loading live feed...
          </div>
        ) : items.length === 0 ? (
          <div className="wn-card-light" style={{ textAlign: 'center' }}>
            <div style={{ fontWeight: 800 }}>No live shows or products in {category}</div>
            <button type="button" className="wn-btn wn-btn-brand" onClick={() => setCategory('For You')}>
              Show For You
            </button>
          </div>
        ) : (
          <div className="shows-grid-2">
            {items.map((item) => {
              const liveSec =
                item.activeAuction && item.activeAuction.status === 'live'
                  ? Math.max(0, Math.ceil((item.activeAuction.endsAt - nowMs) / 1000))
                  : null;

              return (
                <div
                  key={item.id}
                  className="wn-show-card"
                  style={{ cursor: 'pointer' }}
                  onClick={() => openInVerticalSwipe(item.targetId)}
                >
                  {/* Seller Header Above Thumbnail (Whatnot Style) */}
                  <Link
                    to={`/sellers/${item.sellerId}`}
                    onClick={(e) => e.stopPropagation()}
                    className="wn-seller-top"
                  >
                    <span
                      className="avatar-circle"
                      style={{ width: 22, height: 22, fontSize: '0.66rem', background: item.sellerAvatarColor }}
                    >
                      {item.sellerName[0].toUpperCase()}
                    </span>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.sellerName}
                    </span>
                  </Link>

                  {/* Portrait 9:12 Thumbnail */}
                  <div className="wn-card-media">
                    <img src={resolveMediaUrl(item.imageUrl)} alt={item.title} loading="lazy" />

                    <div className="wn-card-top">
                      {item.isLive ? (
                        <span className="pill-live" style={{ background: '#e11d48' }}>
                          Live · {item.viewerCount}
                        </span>
                      ) : item.kind === 'show' ? (
                        <span className="pill-upcoming">Upcoming</span>
                      ) : (
                        <span className="pill-upcoming">{formatMoney(item.priceCents)}</span>
                      )}
                    </div>

                    {item.videoUrl && (
                      <span
                        style={{
                          position: 'absolute',
                          top: '50%',
                          left: '50%',
                          transform: 'translate(-50%, -50%)',
                          width: 40,
                          height: 40,
                          borderRadius: 999,
                          background: 'rgba(0, 0, 0, 0.5)',
                          border: '1.5px solid rgba(255, 255, 255, 0.78)',
                          display: 'grid',
                          placeItems: 'center',
                          pointerEvents: 'none',
                        }}
                      >
                        <Play size={18} color="#ffffff" fill="#ffffff" />
                      </span>
                    )}

                    {item.activeAuction && item.activeAuction.status === 'live' && (
                      <div className="wn-card-bid-overlay">
                        <span>{formatMoney(item.activeAuction.currentBidCents)}</span>
                        <span style={{ color: '#ffe600' }}>
                          {liveSec !== null ? `00:${String(liveSec).padStart(2, '0')}` : 'LIVE'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Bold 2-line Title & Blue Category Below Thumbnail */}
                  <div className="wn-card-title">{item.title}</div>
                  <div className="wn-cat-link">
                    {item.category}
                    {item.kind === 'product' ? ` · ${formatMoney(item.priceCents)}` : ''}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
