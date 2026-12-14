import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PackageCheck, RotateCcw, ShoppingBag, Star, Truck } from 'lucide-react';
import { api, formatMoney } from '../lib/api';
import { Order, OrderStatus, ShipmentRecord, User } from '../types';

const STEPS: OrderStatus[] = ['processing', 'packed', 'shipped', 'delivered'];

export const OrdersPage: React.FC<{
  currentUser: User | null;
  onRequireAuth: () => void;
}> = ({ currentUser, onRequireAuth }) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [trackingMap, setTrackingMap] = useState<Record<string, { shipments: ShipmentRecord[] }>>({});
  const [reviewOrderId, setReviewOrderId] = useState<string | null>(null);
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [orderNotice, setOrderNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!currentUser) return;
    setLoading(true);
    api
      .getOrders({ buyerId: currentUser.id })
      .then(setOrders)
      .finally(() => setLoading(false));
  }, [currentUser]);

  if (!currentUser) {
    return (
      <div className="mobile-feed-body">
        <div className="wn-card-light">
          <h3 style={{ margin: 0 }}>Orders & Tracking</h3>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted-light)' }}>
            Sign in to view your auction wins, cart orders, and shipping tracker.
          </p>
          <button type="button" className="wn-btn wn-btn-brand" onClick={onRequireAuth}>
            Sign In
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mobile-feed-body">
      <div className="section-heading">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <ShoppingBag size={16} color="#ff245b" />
          My Orders ({orders.length})
        </span>
      </div>
      {orderNotice && <div className="tag-pill sold" style={{ alignSelf: 'flex-start' }}>{orderNotice}</div>}

      {loading ? (
        <div style={{ color: 'var(--muted-light)', fontSize: '0.84rem' }}>Loading orders...</div>
      ) : orders.length === 0 ? (
        <div className="wn-card-light">
          <div style={{ fontSize: '0.84rem', color: 'var(--muted-light)' }}>
            No orders yet. Swipe through live shows or shop the catalog!
          </div>
          <Link to="/" className="wn-btn wn-btn-brand">
            Explore Feed
          </Link>
        </div>
      ) : (
        orders.map((o) => {
          const normalizedStatus = o.status === 'paid' ? 'processing' : o.status;
          const stepIdx = STEPS.indexOf(normalizedStatus);
          const isClosed = o.status === 'cancelled' || o.status === 'refunded';
          const canCancel = o.status === 'paid' || o.status === 'processing' || o.status === 'packed';
          return (
            <div key={o.id} className="wn-card-light" style={{ gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: '0.88rem' }}>{o.listingTitle}</div>
                  {o.selectedVariant && (
                    <div style={{ fontSize: '0.72rem', color: 'var(--brand-accent)', fontWeight: 700 }}>
                      Variant: {o.selectedVariant}
                    </div>
                  )}
                  <div style={{ fontSize: '0.74rem', color: 'var(--muted-light)', marginTop: 2 }}>
                    @{o.sellerName} · {o.saleType === 'auction' ? 'Live Auction' : 'Marketplace'}
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontWeight: 900, fontSize: '0.94rem', color: 'var(--brand-accent)' }}>
                    {formatMoney(o.amountCents + o.shippingCents)}
                  </div>
                  <span className={`tag-pill ${o.status === 'delivered' || o.status === 'shipped' ? 'sold' : isClosed ? 'live' : ''}`}>
                    {o.status.toUpperCase()}
                  </span>
                </div>
              </div>

              {!isClosed ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
                  {STEPS.map((st, idx) => (
                    <div key={st} style={{ textAlign: 'center' }}>
                      <div
                        style={{
                          height: 4,
                          borderRadius: 999,
                          background: idx <= stepIdx ? 'var(--brand-gradient)' : '#e5e7eb',
                          marginBottom: 4,
                        }}
                      />
                      <span style={{ fontSize: '0.66rem', fontWeight: idx <= stepIdx ? 800 : 600, color: idx <= stepIdx ? '#111216' : '#9ca3af' }}>
                        {st.toUpperCase()}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: '0.76rem', color: '#be123c', background: '#fff1f2', padding: '6px 9px', borderRadius: 8 }}>
                  Refund issued to wallet{o.refundReason ? ` · ${o.refundReason}` : ''}
                </div>
              )}

              {o.shippingAddress && (
                <div style={{ fontSize: '0.73rem', color: 'var(--muted-light)' }}>
                  Ship to: {o.shippingAddress}
                </div>
              )}

              {o.trackingNumber && (
                <div style={{ fontSize: '0.74rem', color: '#059669', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 5 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    {o.status === 'delivered' ? <PackageCheck size={14} /> : <Truck size={14} />}
                    Tracking: {o.trackingNumber}
                  </span>
                  <button
                    type="button"
                    className="wn-btn"
                    style={{ padding: '3px 8px', fontSize: '0.68rem' }}
                    onClick={async () => {
                      const info = await api.getOrderTracking(o.id);
                      setTrackingMap((m) => ({ ...m, [o.id]: { shipments: info.shipments } }));
                    }}
                  >
                    Track Details
                  </button>
                </div>
              )}

              {trackingMap[o.id]?.shipments?.map((s) => (
                <div key={s.id} style={{ fontSize: '0.74rem', background: 'var(--surface-light)', padding: '6px 9px', borderRadius: 8 }}>
                  <strong>{s.carrierName || s.provider.toUpperCase()}</strong> · Tracking: <code>{s.trackingNumber}</code> · Status: {s.status.toUpperCase()}
                </div>
              ))}

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {canCancel && (
                  <button
                    type="button"
                    className="wn-btn"
                    style={{ padding: '5px 10px', fontSize: '0.72rem', color: '#e11d48' }}
                    onClick={async () => {
                      const updated = await api.cancelOrder(o.id, 'Cancelled by buyer before shipping');
                      setOrders((prev) => prev.map((x) => (x.id === o.id ? updated : x)));
                    }}
                  >
                    <RotateCcw size={12} /> Cancel &amp; Refund to Wallet
                  </button>
                )}
                {(o.status === 'delivered' || o.status === 'shipped') && (
                  <button
                    type="button"
                    className="wn-btn"
                    style={{ padding: '5px 10px', fontSize: '0.72rem' }}
                    onClick={() => setReviewOrderId((prev) => (prev === o.id ? null : o.id))}
                  >
                    <Star size={12} color="#f59e0b" /> Review Seller
                  </button>
                )}
              </div>

              {reviewOrderId === o.id && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await api.submitSellerReview(o.sellerId, {
                      rating: revRating,
                      comment: revComment.trim(),
                      orderId: o.id,
                    });
                    setReviewOrderId(null);
                    setRevComment('');
                    setOrderNotice(`Thanks! Your ${revRating}★ review for @${o.sellerName} was posted.`);
                  }}
                  style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 6, borderTop: '1px solid var(--border-light)' }}
                >
                  <select
                    value={revRating}
                    onChange={(e) => setRevRating(Number(e.target.value))}
                    style={{ padding: '6px 8px', borderRadius: 8, border: '1px solid var(--border-light)', fontSize: '16px' }}
                  >
                    <option value={5}>5 ★</option>
                    <option value={4}>4 ★</option>
                    <option value={3}>3 ★</option>
                    <option value={2}>2 ★</option>
                    <option value={1}>1 ★</option>
                  </select>
                  <input
                    value={revComment}
                    onChange={(e) => setRevComment(e.target.value)}
                    placeholder={`Review @${o.sellerName}...`}
                    style={{ flex: 1, minWidth: 150, background: 'var(--surface-light)', border: '1px solid var(--border-light)', borderRadius: 8, padding: '6px 9px', fontSize: '16px' }}
                  />
                  <button type="submit" className="wn-btn wn-btn-brand">Submit</button>
                </form>
              )}
            </div>
          );
        })
      )}
    </div>
  );
};
