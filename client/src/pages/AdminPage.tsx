import React, { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, Shield, Trash2 } from 'lucide-react';
import { api, formatMoney } from '../lib/api';
import { AdminStats, BidRecord, IntegrationsStatus, ModerationReport, Order, PaymentIntent, PlatformSettings, Product, PublicAuctionState, ShipmentRecord, Show, SuspiciousEvent, User, UserRole } from '../types';

export const AdminPage: React.FC<{
  currentUser: User | null;
  onRequireAuth: () => void;
}> = ({ currentUser, onRequireAuth }) => {
  const [tab, setTab] = useState<'stats' | 'users' | 'products' | 'shows' | 'auctions' | 'orders' | 'payments' | 'shipping' | 'reports' | 'suspicious' | 'settings'>('stats');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [shows, setShows] = useState<Show[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [payments, setPayments] = useState<PaymentIntent[]>([]);
  const [shipments, setShipments] = useState<ShipmentRecord[]>([]);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationsStatus | null>(null);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [suspicious, setSuspicious] = useState<SuspiciousEvent[]>([]);
  const [auctions, setAuctions] = useState<{ active: PublicAuctionState[]; recentBids: BidRecord[] }>({
    active: [],
    recentBids: [],
  });
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!currentUser || currentUser.role !== 'admin') return;
    setError(null);
    try {
      const [s, u, p, sh, o, a, r, susp, pays, ships, cfg] = await Promise.all([
        api.adminGetStats(),
        api.adminGetUsers(),
        api.adminGetProducts(),
        api.adminGetShows(),
        api.adminGetOrders(),
        api.adminGetAuctions(),
        api.adminGetReports(),
        api.adminGetSuspicious(),
        api.adminGetPayments(),
        api.adminGetShipments(),
        api.getIntegrations(),
      ]);
      setStats(s);
      setUsers(u);
      setProducts(p);
      setShows(sh);
      setOrders(o);
      setAuctions(a);
      setReports(r);
      setSuspicious(susp);
      setPayments(pays);
      setShipments(ships);
      setSettings(cfg.settings);
      setIntegrations(cfg.integrations);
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
            Access requires an administrator account. Sign in with an admin role to inspect platform operations.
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
        {(['stats', 'users', 'products', 'shows', 'auctions', 'orders', 'payments', 'shipping', 'reports', 'suspicious', 'settings'] as const).map((t) => (
          <button key={t} type="button" className={`cat-chip ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>
            {t.toUpperCase()}
            {t === 'reports' && stats?.openReportsCount ? ` (${stats.openReportsCount})` : ''}
            {t === 'suspicious' && stats?.suspiciousCount ? ` (${stats.suspiciousCount})` : ''}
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
          <div className="kpi-card">
            <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)', fontWeight: 700 }}>OPEN REPORTS</div>
            <div className="kpi-val" style={{ color: stats.openReportsCount ? '#e11d48' : undefined }}>{stats.openReportsCount ?? 0}</div>
          </div>
          <div className="kpi-card">
            <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)', fontWeight: 700 }}>SECURITY EVENTS</div>
            <div className="kpi-val">{stats.suspiciousCount ?? 0}</div>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="wn-card-light">
          {users.map((u) => (
            <div key={u.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 8, borderTop: '1px solid var(--border-light)' }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: 4 }}>
                  @{u.username}
                  {u.isVerified && <BadgeCheck size={14} color="#3b82f6" />}
                  {u.isBanned && <span className="tag-pill live">BANNED</span>}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)' }}>{u.email}</div>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                {u.role === 'seller' && (
                  <button
                    type="button"
                    className={`wn-btn ${u.isVerified ? 'wn-btn-brand' : ''}`}
                    style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                    onClick={async () => {
                      await api.adminUpdateUser(u.id, { isVerified: !u.isVerified });
                      await loadAll();
                    }}
                  >
                    {u.isVerified ? 'Verified' : 'Verify Seller'}
                  </button>
                )}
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

      {tab === 'reports' && (
        <div className="wn-card-light">
          <div style={{ fontWeight: 800 }}>User Reports ({reports.length})</div>
          {reports.length === 0 ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--muted-light)' }}>No submitted reports yet.</div>
          ) : (
            reports.map((r) => (
              <div key={r.id} style={{ paddingTop: 8, borderTop: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div style={{ fontSize: '0.8rem' }}>
                  <strong>{r.targetType.toUpperCase()}: {r.targetId}</strong>{' '}
                  <span className={`tag-pill ${r.status === 'open' ? 'live' : 'sold'}`}>{r.status.toUpperCase()}</span>
                  <div style={{ color: 'var(--muted-light)', marginTop: 2 }}>
                    Reported by @{r.reporterName}: &ldquo;{r.reason}&rdquo;
                  </div>
                </div>
                {r.status === 'open' && (
                  <div style={{ display: 'flex', gap: 5 }}>
                    <button
                      type="button"
                      className="wn-btn wn-btn-brand"
                      style={{ padding: '4px 8px', fontSize: '0.7rem' }}
                      onClick={async () => {
                        await api.adminResolveReport(r.id, 'resolved', 'Reviewed by Trust & Ops');
                        await loadAll();
                      }}
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      className="wn-btn"
                      style={{ padding: '4px 8px', fontSize: '0.7rem' }}
                      onClick={async () => {
                        await api.adminResolveReport(r.id, 'dismissed', 'Dismissed');
                        await loadAll();
                      }}
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'suspicious' && (
        <div className="wn-card-light">
          <div style={{ fontWeight: 800 }}>Security &amp; Suspicious Activity ({suspicious.length})</div>
          {suspicious.length === 0 ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--muted-light)' }}>No security alerts recorded.</div>
          ) : (
            suspicious.map((ev) => (
              <div key={ev.id} style={{ paddingTop: 8, borderTop: '1px solid var(--border-light)', fontSize: '0.8rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{ev.eventType} (@{ev.username})</strong>
                  <span className={`tag-pill ${ev.severity === 'high' ? 'live' : ''}`}>{ev.severity.toUpperCase()}</span>
                </div>
                <div style={{ color: 'var(--muted-light)', fontSize: '0.74rem', marginTop: 2 }}>{ev.details}</div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'payments' && (
        <div className="wn-card-light">
          <div style={{ fontWeight: 800 }}>Payments Overview ({payments.length})</div>
          {payments.length === 0 ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--muted-light)' }}>No checkout payment intents recorded yet.</div>
          ) : (
            payments.map((pi) => (
              <div key={pi.id} style={{ paddingTop: 8, borderTop: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                <div>
                  <strong>{pi.methodLabel}</strong> ({pi.provider || 'wallet_test'})
                  <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)' }}>Intent {pi.id}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <strong>{formatMoney(pi.amountCents + pi.shippingCents)}</strong>
                  <div><span className={`tag-pill ${pi.status === 'confirmed' ? 'sold' : pi.status === 'failed' ? 'live' : ''}`}>{pi.status.toUpperCase()}</span></div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'shipping' && (
        <div className="wn-card-light">
          <div style={{ fontWeight: 800 }}>Shipping &amp; Logistics Overview ({shipments.length})</div>
          {shipments.length === 0 ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--muted-light)' }}>No carrier shipments dispatched yet.</div>
          ) : (
            shipments.map((sh) => (
              <div key={sh.id} style={{ paddingTop: 8, borderTop: '1px solid var(--border-light)', fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between' }}>
                <div>
                  <strong>{sh.carrierName || sh.provider.toUpperCase()}</strong>
                  <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)' }}>
                    Order {sh.orderId} · Tracking: <code>{sh.trackingNumber}</code>
                  </div>
                </div>
                <span className="tag-pill sold">{sh.status.toUpperCase()}</span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'settings' && settings && (
        <div className="wn-card-light" style={{ gap: 12 }}>
          <div style={{ fontWeight: 800 }}>Platform Settings &amp; Integrations</div>
          {integrations && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <span className={`tag-pill ${integrations.livekitConfigured ? 'sold' : 'live'}`}>
                LiveKit: {integrations.livekitConfigured ? 'CONFIGURED' : 'MISSING KEYS'}
              </span>
              <span className={`tag-pill ${integrations.razorpayConfigured ? 'sold' : ''}`}>
                Razorpay: {integrations.razorpayConfigured ? 'LIVE KEYS' : 'TEST WALLET MODE'}
              </span>
              <span className={`tag-pill ${integrations.shiprocketConfigured ? 'sold' : ''}`}>
                Shiprocket: {integrations.shiprocketConfigured ? 'CONNECTED' : 'MANUAL CARRIER'}
              </span>
              <span className={`tag-pill ${integrations.cloudinaryConfigured ? 'sold' : ''}`}>
                Media Storage: {integrations.cloudinaryConfigured ? 'CLOUDINARY' : 'LOCAL DISK'}
              </span>
            </div>
          )}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.adminUpdateSettings(settings);
              await loadAll();
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div className="wn-field">
                <label>Platform Fee Rate (0.00 - 0.35)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="0.35"
                  value={settings.platformFeeRate}
                  onChange={(e) => setSettings({ ...settings, platformFeeRate: Number(e.target.value) })}
                />
              </div>
              <div className="wn-field">
                <label>Flat Shipping Rate (cents)</label>
                <input
                  type="number"
                  min="0"
                  max="50000"
                  value={settings.flatShippingCents}
                  onChange={(e) => setSettings({ ...settings, flatShippingCents: Number(e.target.value) })}
                />
              </div>
            </div>
            <div className="wn-field">
              <label>Platform Banner Notice</label>
              <input
                value={settings.announcement}
                onChange={(e) => setSettings({ ...settings, announcement: e.target.value })}
                placeholder="Optional sitewide announcement..."
              />
            </div>
            <button type="submit" className="wn-btn wn-btn-brand" style={{ alignSelf: 'flex-start' }}>
              Save Platform Settings
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
