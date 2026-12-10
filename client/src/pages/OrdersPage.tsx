import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import { api, formatMoney } from '../lib/api';
import { Order, User } from '../types';

export const OrdersPage: React.FC<{
  currentUser: User | null;
  onRequireAuth: () => void;
}> = ({ currentUser, onRequireAuth }) => {
  const [orders, setOrders] = useState<Order[]>([]);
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
          <h3 style={{ margin: 0 }}>Activity</h3>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted-light)' }}>
            Sign in to view your auction wins and Buy-It-Now purchases.
          </p>
          <button type="button" className="wn-btn wn-btn-yellow" onClick={onRequireAuth}>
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
          <ShoppingBag size={16} />
          Purchases ({orders.length})
        </span>
      </div>

      {loading ? (
        <div style={{ color: 'var(--muted-light)', fontSize: '0.84rem' }}>Loading orders...</div>
      ) : orders.length === 0 ? (
        <div className="wn-card-light">
          <div style={{ fontSize: '0.84rem', color: 'var(--muted-light)' }}>
            No wins or purchases yet. Jump into a live show and slide to bid!
          </div>
          <Link to="/" className="wn-btn wn-btn-yellow">
            Browse Live Shows
          </Link>
        </div>
      ) : (
        orders.map((o) => (
          <div
            key={o.id}
            className="wn-card-light"
            style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: '0.86rem' }}>{o.listingTitle}</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--muted-light)', marginTop: 2 }}>
                @{o.sellerName} · {o.saleType === 'auction' ? 'Auction Win' : 'Buy Now'}
              </div>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontWeight: 900, fontSize: '0.9rem' }}>
                {formatMoney(o.amountCents + o.shippingCents)}
              </div>
              <span className={`tag-pill ${o.status === 'shipped' ? 'sold' : ''}`}>
                {o.status.toUpperCase()}
              </span>
            </div>
          </div>
        ))
      )}
    </div>
  );
};
