import React, { useCallback, useEffect, useState } from 'react';
import { Shield, Trash2 } from 'lucide-react';
import { api, formatMoney } from '../lib/api';
import { AdminStats, BidRecord, Order, Product, PublicAuctionState, Show, User, UserRole } from '../types';

export const AdminPage: React.FC<{
  currentUser: User | null;
  onRequireAuth: () => void;
}> = ({ currentUser, onRequireAuth }) => {
  const [tab, setTab] = useState<'stats' | 'users' | 'products' | 'shows' | 'auctions' | 'orders'>('stats');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [shows, setShows] = useState<Show[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [auctions, setAuctions] = useState<{ active: PublicAuctionState[]; recentBids: BidRecord[] }>({
    active: [],
    recentBids: [],
  });
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!currentUser || currentUser.role !== 'admin') return;
    setError(null);
    try {
      const [s, u, p, sh, o, a] = await Promise.all([
        api.adminGetStats(),
        api.adminGetUsers(),
        api.adminGetProducts(),
        api.adminGetShows(),
        api.adminGetOrders(),
        api.adminGetAuctions(),
      ]);
      setStats(s);
      setUsers(u);
      setProducts(p);
      setShows(sh);
      setOrders(o);
      setAuctions(a);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin load failed');
    }
  }, [currentUser]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (!currentUser || currentUser.role !== 'admin') {
    return (
      <div className="mobile-feed-body">
        <div className="wn-card-light">
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 7 }}>
            <Shield size={18} color="#ff245b" />
            Admin Dashboard (RBAC Protected)
          </h3>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted-light)' }}>
            Access requires the <strong>admin</strong> role. Sign in with <strong>@shopon_admin</strong> (`admin@shopon.live` / `shopon1234`) to inspect platform operations.
          </p>
          <button type="button" className="wn-btn wn-btn-brand" onClick={onRequireAuth}>
            Sign In as Admin
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mobile-feed-body">
      <div className="section-heading">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Shield size={17} color="#ff245b" />
          SHOPON Admin Console
        </span>
        <button type="button" className="wn-btn" style={{ padding: '4px 10px', fontSize: '0.72rem' }} onClick={loadAll}>
          Refresh
        </button>
      </div>

      {error && <div className="tag-pill live">{error}</div>}

      <div className="cat-scroll" style={{ padding: 0 }}>
        {(['stats', 'users', 'products', 'shows', 'auctions', 'orders'] as const).map((t) => (
          <button key={t} type="button" className={`cat-chip ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
            {t.toUpperCase()}
          </button>
        ))}
      </div>

      {tab === 'stats' && stats && (
        <div className="kpi-grid">
          <div className="kpi-card">
            <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)', fontWeight: 700 }}>PLATFORM GMV</div>
            <div className="kpi-val">{formatMoney(stats.gmvCents)}</div>
          </div>
          <div className="kpi-card">
            <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)', fontWeight: 700 }}>PLATFORM FEES</div>
            <div className="kpi-val" style={{ color: '#059669' }}>{formatMoney(stats.platformFeesCents)}</div>
          </div>
          <div className="kpi-card">
            <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)', fontWeight: 700 }}>USERS / SELLERS</div>
            <div className="kpi-val">{stats.usersCount} / {stats.sellersCount}</div>
          </div>
          <div className="kpi-card">
            <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)', fontWeight: 700 }}>LIVE SHOWS / AUCTIONS</div>
            <div className="kpi-val">{stats.liveShowsCount} / {stats.activeAuctionsCount}</div>
          </div>
          <div className="kpi-card">
            <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)', fontWeight: 700 }}>ACTIVE PRODUCTS</div>
            <div className="kpi-val">{stats.productsCount}</div>
          </div>
          <div className="kpi-card">
            <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)', fontWeight: 700 }}>TOTAL ORDERS</div>
            <div className="kpi-val">{stats.ordersCount}</div>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="wn-card-light">
          {users.map((u) => (
            <div key={u.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 8, borderTop: '1px solid var(--border-light)' }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.84rem' }}>
                  @{u.username} {u.isBanned && <span className="tag-pill live">BANNED</span>}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)' }}>{u.email}</div>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <select
                  value={u.role}
                  onChange={async (e) => {
                    await api.adminUpdateUser(u.id, { role: e.target.value as UserRole });
                    await loadAll();
                  }}
                  style={{ padding: '4px 8px', borderRadius: 8, border: '1px solid var(--border-light)', fontSize: '0.74rem' }}
                >
                  <option value="buyer">buyer</option>
                  <option value="seller">seller</option>
                  <option value="admin">admin</option>
                </select>
                {u.id !== currentUser.id && (
                  <button
                    type="button"
                    className={`wn-btn ${u.isBanned ? '' : 'wn-btn-danger'}`}
                    style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                    onClick={async () => {
                      await api.adminUpdateUser(u.id, { isBanned: !u.isBanned });
                      await loadAll();
                    }}
                  >
                    {u.isBanned ? 'Unban' : 'Ban'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'products' && (
        <div className="wn-card-light">
          {products.map((p) => (
            <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 8, borderTop: '1px solid var(--border-light)' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{p.title}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)' }}>
                  @{p.sellerName} · {formatMoney(p.priceCents)} · stock {p.stock} · {p.isActive ? 'Active' : 'Removed'}
                </div>
              </div>
              {p.isActive && (
                <button
                  type="button"
                  className="wn-btn wn-btn-danger"
                  style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                  onClick={async () => {
                    await api.adminDeleteProduct(p.id);
                    await loadAll();
                  }}
                >
                  <Trash2 size={12} /> Remove
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'shows' && (
        <div className="wn-card-light">
          {shows.map((s) => (
            <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 8, borderTop: '1px solid var(--border-light)' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{s.title}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)' }}>
                  @{s.sellerName} · {s.status.toUpperCase()} · {s.viewerCount} viewers
                </div>
              </div>
              {s.status === 'live' && (
                <button
                  type="button"
                  className="wn-btn wn-btn-danger"
                  style={{ padding: '4px 9px', fontSize: '0.72rem' }}
                  onClick={async () => {
                    await api.adminEndShow(s.id);
                    await loadAll();
                  }}
                >
                  Force End
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'auctions' && (
        <div className="wn-card-light">
          <div style={{ fontWeight: 800 }}>Live Auctions ({auctions.active.length})</div>
          {auctions.active.map((a) => (
            <div key={a.id} style={{ fontSize: '0.82rem', paddingTop: 6, borderTop: '1px solid var(--border-light)' }}>
              <strong>{a.title}</strong> — {formatMoney(a.currentBidCents)} ({a.bidCount} bids, high: @{a.highBidderName || 'none'})
            </div>
          ))}
          <div style={{ fontWeight: 800, marginTop: 8 }}>Recent Bid Log ({auctions.recentBids.length})</div>
          {auctions.recentBids.map((b) => (
            <div key={b.id} style={{ fontSize: '0.76rem', color: 'var(--muted-light)', paddingTop: 4 }}>
              @{b.username} bid {formatMoney(b.amountCents)} on listing {b.listingId}
            </div>
          ))}
        </div>
      )}

      {tab === 'orders' && (
        <div className="wn-card-light">
          {orders.map((o) => (
            <div key={o.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', paddingTop: 8, borderTop: '1px solid var(--border-light)' }}>
              <div>
                <strong>{o.listingTitle}</strong>
                <div style={{ color: 'var(--muted-light)', fontSize: '0.72rem' }}>
                  @{o.buyerName} → @{o.sellerName}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <strong>{formatMoney(o.amountCents)}</strong>
                <div><span className="tag-pill">{o.status.toUpperCase()}</span></div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
