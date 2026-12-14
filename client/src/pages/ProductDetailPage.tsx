import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  Flag,
  HelpCircle,
  MessageCircle,
  Pause,
  Play,
  ShoppingBag,
  ShoppingCart,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api, formatMoney, resolveMediaUrl } from '../lib/api';
import { Product, ProductQuestion, User } from '../types';

interface GalleryEntry {
  type: 'image' | 'video';
  url: string;
  poster?: string;
}

export const ProductDetailPage: React.FC<{
  currentUser: User | null;
  onRequireAuth: () => void;
  onCartUpdated: () => void;
}> = ({ currentUser, onRequireAuth, onCartUpdated }) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [product, setProduct] = useState<Product | null>(null);
  const [questions, setQuestions] = useState<ProductQuestion[]>([]);
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [askingQ, setAskingQ] = useState(false);
  const [qty, setQty] = useState(1);
  const [wishlisted, setWishlisted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  const [activeMediaIdx, setActiveMediaIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setActiveMediaIdx(0);
    setIsPlaying(false);
    Promise.all([
      api.getProduct(id),
      api.getProductQuestions(id).catch(() => [] as ProductQuestion[]),
    ])
      .then(([p, qs]) => {
        setProduct(p);
        setWishlisted(Boolean(p.wishlisted));
        setSelectedColor(p.colors?.[0] || '');
        setSelectedSize(p.sizes?.[0] || '');
        setQuestions(qs);
      })
      .catch(() => setProduct(null))
      .finally(() => setLoading(false));
  }, [id]);

  const gallery = useMemo<GalleryEntry[]>(() => {
    if (!product) return [];
    const seen = new Set<string>();
    const entries: GalleryEntry[] = [];

    const pushImage = (raw: string) => {
      const resolved = resolveMediaUrl(raw);
      if (resolved && !seen.has(resolved)) {
        seen.add(resolved);
        entries.push({ type: 'image', url: resolved });
      }
    };

    pushImage(product.imageUrl);
    for (const extra of product.mediaUrls || []) {
      pushImage(extra);
    }
    if (product.videoUrl) {
      entries.push({
        type: 'video',
        url: resolveMediaUrl(product.videoUrl),
        poster: resolveMediaUrl(product.imageUrl),
      });
    }
    return entries;
  }, [product]);

  if (loading) return <div className="mobile-feed-body">Loading product...</div>;
  if (!product) {
    return (
      <div className="mobile-feed-body">
        <div className="wn-card-light">
          <div>Product not found.</div>
          <Link to="/browse" className="wn-btn wn-btn-brand">Back to Shop</Link>
        </div>
      </div>
    );
  }

  const activeMedia = gallery[activeMediaIdx] ?? gallery[0];

  const handleAddToCart = async (goToCart: boolean) => {
    if (!currentUser) return onRequireAuth();
    try {
      await api.addToCart(product.id, qty, { selectedColor, selectedSize });
      onCartUpdated();
      if (goToCart) navigate('/cart');
      else setMsg('Added to shopping cart!');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to add');
    }
  };

  const handleWishlist = async () => {
    if (!currentUser) return onRequireAuth();
    const res = await api.toggleWishlist(product.id);
    setWishlisted(res.wishlisted);
  };

  const togglePlayPause = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  };

  return (
    <div className="mobile-feed-body">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button type="button" className="wn-btn" onClick={() => navigate(-1)}>
          <ArrowLeft size={14} />
          Back
        </button>
        <div style={{ display: 'flex', gap: 6 }}>
          {product.videoUrl && (
            <button
              type="button"
              className="wn-btn wn-btn-brand"
              style={{ padding: '6px 10px', fontSize: '0.74rem' }}
              onClick={() => navigate(`/reels?start=${product.id}`)}
            >
              <Play size={12} fill="#fff" />
              Reels View
            </button>
          )}
          <button type="button" className="wn-btn" onClick={handleWishlist}>
            <Bookmark size={14} color={wishlisted ? '#ff245b' : '#111216'} fill={wishlisted ? '#ff245b' : 'none'} />
            {wishlisted ? 'Saved' : 'Wishlist'}
          </button>
        </div>
      </div>

      <div className="wn-card-light" style={{ padding: 0, overflow: 'hidden' }}>
        {/* Unified Image & Video Main Stage */}
        <div style={{ position: 'relative', background: '#090a0e', aspectRatio: '1 / 1', width: '100%' }}>
          {activeMedia?.type === 'video' ? (
            <>
              <video
                ref={videoRef}
                key={activeMedia.url}
                src={activeMedia.url}
                poster={activeMedia.poster}
                controls
                playsInline
                muted={isMuted}
                preload="metadata"
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
              />
              <div style={{ position: 'absolute', top: 10, left: 10, right: 10, display: 'flex', justifyContent: 'space-between', pointerEvents: 'none' }}>
                <span className="pill-live" style={{ pointerEvents: 'auto' }}>▶ DEMO VIDEO</span>
                <div style={{ display: 'flex', gap: 6, pointerEvents: 'auto' }}>
                  <button
                    type="button"
                    className="room-icon-btn"
                    style={{ width: 32, height: 32 }}
                    onClick={togglePlayPause}
                    aria-label={isPlaying ? 'Pause video' : 'Play video'}
                  >
                    {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                  </button>
                  <button
                    type="button"
                    className="room-icon-btn"
                    style={{ width: 32, height: 32 }}
                    onClick={() => setIsMuted((m) => !m)}
                    aria-label={isMuted ? 'Unmute video' : 'Mute video'}
                  >
                    {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <img
              src={activeMedia?.url}
              alt={product.title}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          )}
        </div>

        {/* Gallery Thumbnail Strip (Images + Demo Video together) */}
        {gallery.length > 1 && (
          <div style={{ display: 'flex', gap: 8, padding: '10px 14px 0', overflowX: 'auto' }}>
            {gallery.map((media, idx) => (
              <button
                key={`${media.url}-${idx}`}
                type="button"
                onClick={() => {
                  setActiveMediaIdx(idx);
                  setIsPlaying(false);
                }}
                style={{
                  position: 'relative',
                  width: 58,
                  height: 58,
                  borderRadius: 10,
                  overflow: 'hidden',
                  padding: 0,
                  flexShrink: 0,
                  cursor: 'pointer',
                  border: activeMediaIdx === idx ? '2.5px solid var(--brand-accent)' : '1px solid var(--border-light)',
                  background: '#111216',
                }}
              >
                <img
                  src={media.type === 'video' ? media.poster || resolveMediaUrl(product.imageUrl) : media.url}
                  alt={`Gallery ${idx + 1}`}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: media.type === 'video' ? 0.72 : 1 }}
                />
                {media.type === 'video' && (
                  <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(0,0,0,0.35)' }}>
                    <Play size={18} color="#fff" fill="#fff" />
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="tag-pill">{product.category}</span>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: product.stock > 0 ? '#059669' : '#e11d48' }}>
              {product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
            </span>
          </div>

          <h2 style={{ margin: 0, fontSize: '1.12rem', fontWeight: 900 }}>{product.title}</h2>
          <div style={{ fontSize: '1.35rem', fontWeight: 900, color: 'var(--brand-accent)' }}>
            {formatMoney(product.priceCents)}
          </div>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted-light)', lineHeight: 1.45 }}>
            {product.description}
          </p>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Link to={`/sellers/${product.sellerId}`} className="wn-btn">
              Sold by @{product.sellerName} →
            </Link>
            {currentUser?.id !== product.sellerId && (
              <>
                <button
                  type="button"
                  className="wn-btn"
                  onClick={async () => {
                    if (!currentUser) return onRequireAuth();
                    const text = window.prompt(`Send a direct message to @${product.sellerName} about "${product.title}":`);
                    if (!text?.trim()) return;
                    await api.sendDirectMessage(product.sellerId, text.trim(), product.id);
                    setMsg('Direct message sent! Check Activity inbox for replies.');
                  }}
                >
                  <MessageCircle size={13} /> Ask Seller
                </button>
                <button
                  type="button"
                  className="wn-btn"
                  style={{ fontSize: '0.72rem', padding: '6px 9px', color: '#6b7280' }}
                  onClick={async () => {
                    if (!currentUser) return onRequireAuth();
                    const reason = window.prompt(`Report "${product.title}" (reason):`);
                    if (!reason || reason.trim().length < 4) return;
                    await api.createReport({ targetType: 'product', targetId: product.id, reason: reason.trim() });
                    setMsg('Report submitted to Trust & Ops.');
                  }}
                >
                  <Flag size={12} /> Report
                </button>
              </>
            )}
          </div>

          {product.colors && product.colors.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <span style={{ fontSize: '0.76rem', fontWeight: 800 }}>
                Colour: <span style={{ color: 'var(--brand-accent)' }}>{selectedColor}</span>
              </span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {product.colors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`cat-chip ${selectedColor === c ? 'active' : ''}`}
                    onClick={() => setSelectedColor(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}

          {product.sizes && product.sizes.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <span style={{ fontSize: '0.76rem', fontWeight: 800 }}>
                Size: <span style={{ color: 'var(--brand-accent)' }}>{selectedSize}</span>
              </span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {product.sizes.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`cat-chip ${selectedSize === s ? 'active' : ''}`}
                    onClick={() => setSelectedSize(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {product.specs && product.specs.length > 0 && (
            <div
              style={{
                background: 'var(--surface-light)',
                border: '1px solid var(--border-light)',
                borderRadius: 12,
                padding: 10,
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
              }}
            >
              <div style={{ fontSize: '0.76rem', fontWeight: 800 }}>Product Specifications</div>
              {product.specs.map((sp, i) => (
                <div
                  key={`${sp.label}-${i}`}
                  style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', borderTop: i > 0 ? '1px solid var(--border-light)' : 'none', paddingTop: i > 0 ? 4 : 0 }}
                >
                  <span style={{ color: 'var(--muted-light)' }}>{sp.label}</span>
                  <strong>{sp.value}</strong>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 4 }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>Qty:</span>
            <button type="button" className="wn-btn" onClick={() => setQty((q) => Math.max(1, q - 1))}>-</button>
            <strong>{qty}</strong>
            <button type="button" className="wn-btn" onClick={() => setQty((q) => Math.min(Math.max(1, product.stock), q + 1))}>+</button>
          </div>

          {msg && <div className="tag-pill sold">{msg}</div>}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              type="button"
              className="wn-btn"
              disabled={product.stock <= 0}
              onClick={() => handleAddToCart(false)}
            >
              <ShoppingCart size={15} />
              Add to Cart
            </button>
            <button
              type="button"
              className="wn-btn wn-btn-brand"
              disabled={product.stock <= 0}
              onClick={() => handleAddToCart(true)}
            >
              <ShoppingBag size={15} />
              Buy Now
            </button>
          </div>
        </div>
      </div>

      {/* Product Q&A */}
      <div className="wn-card-light" style={{ gap: 10 }}>
        <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
          <HelpCircle size={15} color="#ff245b" />
          Customer Questions ({questions.length})
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!currentUser) return onRequireAuth();
            if (!questionText.trim() || askingQ) return;
            setAskingQ(true);
            try {
              const created = await api.askProductQuestion(product.id, questionText.trim());
              setQuestions((prev) => [created, ...prev]);
              setQuestionText('');
            } finally {
              setAskingQ(false);
            }
          }}
          style={{ display: 'flex', gap: 6 }}
        >
          <input
            value={questionText}
            onChange={(e) => setQuestionText(e.target.value)}
            placeholder="Ask seller about sizing, grading, shipping..."
            style={{ flex: 1, background: 'var(--surface-light)', border: '1px solid var(--border-light)', borderRadius: 10, padding: '8px 10px', fontSize: '16px' }}
          />
          <button type="submit" className="wn-btn wn-btn-dark" disabled={askingQ}>Ask</button>
        </form>
        {questions.length === 0 ? (
          <div style={{ fontSize: '0.78rem', color: 'var(--muted-light)' }}>No questions yet. Ask the seller anything above!</div>
        ) : (
          questions.map((q) => (
            <div key={q.id} style={{ borderTop: '1px solid var(--border-light)', paddingTop: 8, fontSize: '0.8rem' }}>
              <div><strong>Q (@{q.buyerName}):</strong> {q.question}</div>
              {q.answer ? (
                <div style={{ marginTop: 4, color: '#047857' }}>
                  <strong>Seller Reply:</strong> {q.answer}
                </div>
              ) : (
                <div style={{ marginTop: 2, fontSize: '0.72rem', color: 'var(--muted-light)' }}>Awaiting seller answer...</div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
