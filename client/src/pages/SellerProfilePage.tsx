import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, Flag, MapPin, MessageCircle, Play, Star, Users } from 'lucide-react';
import { api, formatMoney, resolveMediaUrl } from '../lib/api';
import { SellerProfileResponse, User } from '../types';
import { ShowCard } from '../components/ShowCard';

export const SellerProfilePage: React.FC<{
  currentUser: User | null;
  onRequireAuth: () => void;
}> = ({ currentUser, onRequireAuth }) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [data, setData] = useState<SellerProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [dmText, setDmText] = useState('');
  const [showMessageBox, setShowMessageBox] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    api
      .getSellerProfile(id)
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="mobile-feed-body">Loading seller store...</div>;
  if (!data) return <div className="mobile-feed-body">Seller not found.</div>;

  const handleFollow = async () => {
    if (!currentUser) return onRequireAuth();
    const res = await api.toggleFollow(data.seller.id);
    setData((prev) =>
      prev ? { ...prev, following: res.following, followerCount: res.followerCount } : prev,
    );
  };

  return (
    <div className="mobile-feed-body">
      <button type="button" className="wn-btn" style={{ alignSelf: 'flex-start' }} onClick={() => navigate(-1)}>
        <ArrowLeft size={14} />
        Back
      </button>

      <div className="wn-card-light">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              className="avatar-circle"
              style={{ width: 48, height: 48, fontSize: '1.2rem', background: data.seller.avatarColor }}
            >
              {data.seller.username[0].toUpperCase()}
            </span>
            <div>
              <div style={{ fontWeight: 900, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: 4 }}>
                {data.seller.displayName}
                {data.seller.isVerified && <BadgeCheck size={15} color="#3b82f6" />}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--muted-light)' }}>
                @{data.seller.username} · <Users size={11} style={{ verticalAlign: 'middle' }} /> {data.followerCount} followers ·{' '}
                {data.avgRating !== null ? `${data.avgRating.toFixed(1)} ★ (${data.reviewCount})` : 'No ratings yet'}
              </div>
            </div>
          </div>

          {currentUser?.id !== data.seller.id && (
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="wn-btn"
                onClick={() => {
                  if (!currentUser) return onRequireAuth();
                  setShowMessageBox((v) => !v);
                }}
              >
                <MessageCircle size={13} /> Message
              </button>
              <button
                type="button"
                className={`wn-btn ${data.following ? '' : 'wn-btn-brand'}`}
                onClick={handleFollow}
              >
                {data.following ? 'Following' : '+ Follow'}
              </button>
            </div>
          )}
        </div>

        {(data.seller.storeName || data.seller.storeLocation || data.seller.shippingPolicy) && (
          <div style={{ fontSize: '0.78rem', background: 'var(--surface-light)', padding: '8px 10px', borderRadius: 10, display: 'flex', flexDirection: 'column', gap: 3 }}>
            {data.seller.storeName && <strong>Store: {data.seller.storeName}</strong>}
            {data.seller.storeLocation && (
              <span style={{ color: 'var(--muted-light)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <MapPin size={12} /> {data.seller.storeLocation}
              </span>
            )}
            {data.seller.shippingPolicy && (
              <span style={{ color: 'var(--muted-light)' }}>{data.seller.shippingPolicy}</span>
            )}
          </div>
        )}

        {data.seller.bio && (
          <div style={{ fontSize: '0.82rem', color: 'var(--muted-light)' }}>{data.seller.bio}</div>
        )}

        {showMessageBox && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!dmText.trim()) return;
              await api.sendDirectMessage(data.seller.id, dmText.trim());
              setDmText('');
              setShowMessageBox(false);
              setStatusMsg('Message sent! Check Activity inbox for replies.');
            }}
            style={{ display: 'flex', gap: 6 }}
          >
            <input
              value={dmText}
              onChange={(e) => setDmText(e.target.value)}
              placeholder={`Message @${data.seller.username}...`}
              style={{ flex: 1, background: 'var(--surface-light)', border: '1px solid var(--border-light)', borderRadius: 10, padding: '8px 10px', fontSize: '16px' }}
            />
            <button type="submit" className="wn-btn wn-btn-brand">Send</button>
          </form>
        )}

        {currentUser?.id !== data.seller.id && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            {statusMsg ? <span className="tag-pill sold">{statusMsg}</span> : <span />}
            <button
              type="button"
              className="wn-btn"
              style={{ padding: '4px 8px', fontSize: '0.7rem', color: '#6b7280' }}
              onClick={async () => {
                if (!currentUser) return onRequireAuth();
                const reason = window.prompt(`Report seller @${data.seller.username} (reason):`);
                if (!reason || reason.trim().length < 4) return;
                await api.createReport({ targetType: 'seller', targetId: data.seller.id, reason: reason.trim() });
                setStatusMsg('Report submitted to Trust & Ops.');
              }}
            >
              <Flag size={11} /> Report Seller
            </button>
          </div>
        )}
      </div>

      <div className="section-heading">Shows ({data.shows.length})</div>
      <div className="shows-grid-2">
        {data.shows.map((s) => (
          <ShowCard key={s.id} show={s} />
        ))}
      </div>

      <div className="section-heading">Catalog ({data.products.length})</div>
      <div className="shows-grid-2">
        {data.products.map((p) => (
          <Link key={p.id} to={`/products/${p.id}`} className="wn-card-light" style={{ padding: 10, gap: 6 }}>
            <div style={{ position: 'relative' }}>
              <img
                src={resolveMediaUrl(p.imageUrl)}
                alt={p.title}
                style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', borderRadius: 10, display: 'block' }}
              />
              {p.videoUrl && (
                <span style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 34, height: 34, borderRadius: 999, background: 'rgba(0,0,0,0.55)', display: 'grid', placeItems: 'center' }}>
                  <Play size={14} color="#fff" fill="#fff" />
                </span>
              )}
            </div>
            <div className="wn-card-title">{p.title}</div>
            <strong style={{ color: 'var(--brand-accent)' }}>{formatMoney(p.priceCents)}</strong>
          </Link>
        ))}
      </div>

      <div className="section-heading">Ratings & Reviews ({data.reviewCount})</div>
      <div className="wn-card-light" style={{ gap: 10 }}>
        {currentUser && currentUser.id !== data.seller.id && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSubmittingReview(true);
              try {
                await api.submitSellerReview(data.seller.id, {
                  rating: reviewRating,
                  comment: reviewComment.trim(),
                });
                setReviewComment('');
                setData(await api.getSellerProfile(data.seller.id));
                setStatusMsg('Review submitted!');
              } finally {
                setSubmittingReview(false);
              }
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 800 }}>Your Rating:</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setReviewRating(n)}
                  className={`cat-chip ${reviewRating === n ? 'active' : ''}`}
                  style={{ padding: '4px 8px', display: 'inline-flex', alignItems: 'center', gap: 3 }}
                >
                  <Star size={12} fill={reviewRating >= n ? 'currentColor' : 'none'} /> {n}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share your experience with this seller..."
                style={{ flex: 1, background: 'var(--surface-light)', border: '1px solid var(--border-light)', borderRadius: 10, padding: '8px 10px', fontSize: '16px' }}
              />
              <button type="submit" className="wn-btn wn-btn-brand" disabled={submittingReview}>
                Post Review
              </button>
            </div>
          </form>
        )}

        {data.reviews.length === 0 ? (
          <div style={{ fontSize: '0.82rem', color: 'var(--muted-light)' }}>No buyer reviews yet.</div>
        ) : (
          data.reviews.map((r) => (
            <div key={r.id} style={{ borderTop: '1px solid var(--border-light)', paddingTop: 8, fontSize: '0.8rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>@{r.buyerName}</strong>
                <span style={{ color: '#f59e0b', fontWeight: 900 }}>{'★'.repeat(r.rating)}</span>
              </div>
              {r.comment && <div style={{ color: 'var(--muted-light)', marginTop: 2 }}>{r.comment}</div>}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
