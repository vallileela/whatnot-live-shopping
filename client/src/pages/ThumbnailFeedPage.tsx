import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Play, User as UserIcon } from 'lucide-react';
import { api, formatMoney, resolveMediaUrl } from '../lib/api';
import { getSocket } from '../lib/socket';
import { FeedItem, PublicAuctionState, User } from '../types';

const CATEGORY_CARDS: Array<{ name: string; image: string; isForYou?: boolean; tint?: string }> = [
  {
    name: 'For You',
    image: '/thumbs/prod-1.jpg',
    isForYou: true,
  },
  {
    name: 'Trading Cards',
    image: '/thumbs/show-pokemon-breaks.jpg',
    tint: 'linear-gradient(180deg, #faf7f2 0%, #f1e2c5 100%)',
  },
  {
    name: 'Sneakers',
    image: '/thumbs/prod-4.jpg',
    tint: 'linear-gradient(180deg, #f8fafc 0%, #fee2e2 100%)',
  },
  {
    name: 'Electronics',
    image: '/thumbs/prod-7.jpg',
    tint: 'linear-gradient(180deg, #f5f8ff 0%, #dbeafe 100%)',
  },
  {
    name: 'Watches',
    image: '/thumbs/prod-8.jpg',
    tint: 'linear-gradient(180deg, #fafafa 0%, #e5e7eb 100%)',
  },
  {
    name: 'Fashion',
    image: '/thumbs/prod-10.jpg',
    tint: 'linear-gradient(180deg, #fdf4ff 0%, #fce7f3 100%)',
  },
  {
    name: 'Gaming',
    image: '/thumbs/prod-9.jpg',
    tint: 'linear-gradient(180deg, #f5f3ff 0%, #ede9fe 100%)',
  },
  {
    name: 'Vintage',
    image: '/thumbs/prod-6.jpg',
    tint: 'linear-gradient(180deg, #fefce8 0%, #fef08a 100%)',
  },
  {
    name: 'Collectibles',
    image: '/thumbs/prod-13.jpg',
    tint: 'linear-gradient(180deg, #f0fdf4 0%, #dcfce7 100%)',
  },
  {
    name: 'Videos',
    image: '/thumbs/prod-11.jpg',
    tint: 'linear-gradient(180deg, #fff1f2 0%, #ffe4e6 100%)',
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
        {CATEGORY_CARDS.map((cat) => {
          const isActive = category === cat.name;
          return (
            <button
              key={cat.name}
              type="button"
              className={`cat-story-card ${isActive ? 'active' : ''}`}
              style={isActive ? undefined : { background: cat.tint }}
              onClick={() => setCategory(cat.name)}
            >
              <span className="cat-story-label">{cat.name}</span>
              {cat.isForYou ? (
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 999,
                    background: isActive ? '#fef3c7' : '#ffffff',
                    display: 'grid',
                    placeItems: 'center',
                    boxShadow: '0 1px 4px rgba(15, 23, 42, 0.12)',
                  }}
                >
                  <UserIcon size={28} color="#111216" fill="#111216" strokeWidth={1.6} />
                </div>
              ) : (
                <img src={cat.image} alt={cat.name} className="cat-story-img" loading="lazy" />
              )}
            </button>
          );
        })}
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
                        <span className="pill-live" style={{ background: '#dc2626', borderRadius: 7 }}>
                          Live · {item.viewerCount}
                        </span>
                      ) : item.kind === 'show' ? (
                        <span className="pill-upcoming" style={{ borderRadius: 7 }}>Upcoming</span>
                      ) : (
                        <span className="pill-upcoming" style={{ borderRadius: 7 }}>{formatMoney(item.priceCents)}</span>
                      )}

                      {item.kind === 'product' && item.videoUrl && (
                        <span
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: 999,
                            background: 'rgba(17, 18, 22, 0.72)',
                            border: '1px solid rgba(255, 255, 255, 0.65)',
                            display: 'grid',
                            placeItems: 'center',
                            pointerEvents: 'none',
                          }}
                        >
                          <Play size={11} color="#ffffff" fill="#ffffff" />
                        </span>
                      )}
                    </div>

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
