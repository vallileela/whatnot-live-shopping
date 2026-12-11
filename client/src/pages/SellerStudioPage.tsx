import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, PackagePlus, Plus, Radio, Trash2, Truck } from 'lucide-react';
import { api, formatMoney } from '../lib/api';
import { Order, OrderStatus, Product, Show, User } from '../types';

interface SellerStudioPageProps {
  currentUser: User | null;
  onRequireAuth: () => void;
}

export const SellerStudioPage: React.FC<SellerStudioPageProps> = ({
  currentUser,
  onRequireAuth,
}) => {
  const [tab, setTab] = useState<'overview' | 'products' | 'shows' | 'orders'>('overview');
  const [myShows, setMyShows] = useState<Show[]>([]);
  const [myProducts, setMyProducts] = useState<Product[]>([]);
  const [sellerOrders, setSellerOrders] = useState<Order[]>([]);
  const [selectedShowId, setSelectedShowId] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create Product Form
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [prodTitle, setProdTitle] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodCat, setProdCat] = useState('Trading Cards');
  const [prodPriceDollars, setProdPriceDollars] = useState('25');
  const [prodStock, setProdStock] = useState('5');
  const [prodImg, setProdImg] = useState('');
  const [prodVid, setProdVid] = useState('');

  // Create Show Form
  const [showTitle, setShowTitle] = useState('');
  const [showCategory, setShowCategory] = useState('Trading Cards');
  const [showDesc, setShowDesc] = useState('');
  const [goLiveNow, setGoLiveNow] = useState(true);

  // Queue Listing Form
  const [itemTitle, setItemTitle] = useState('');
  const [importProdId, setImportProdId] = useState('');
  const [saleType, setSaleType] = useState<'auction' | 'bin'>('auction');
  const [startDollars, setStartDollars] = useState('5');
  const [binDollars, setBinDollars] = useState('25');
  const [durationSeconds, setDurationSeconds] = useState('15');
  const [suddenDeath, setSuddenDeath] = useState(false);
  const [quantity, setQuantity] = useState('3');

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback((c) => (c === msg ? null : c)), 3000);
  };

  const loadData = useCallback(async () => {
    if (!currentUser) return;
    const [allShows, products, orders] = await Promise.all([
      api.getShows(),
      api.getProducts({ sellerId: currentUser.id }),
      api.getOrders({ sellerId: currentUser.id }),
    ]);
    const mine = allShows.filter((s) => s.sellerId === currentUser.id);
    setMyShows(mine);
    setMyProducts(products);
    setSellerOrders(orders);
    if (!selectedShowId && mine.length > 0) {
      setSelectedShowId(mine[0].id);
    }
  }, [currentUser, selectedShowId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!currentUser) {
    return (
      <div className="mobile-feed-body">
        <div className="wn-card-light">
          <h3 style={{ margin: 0 }}>SHOPON Seller Studio</h3>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted-light)' }}>
            Sign in with a seller account (e.g. <strong>@cardvault_live</strong>) to manage products, schedule live shows, run auctions, and ship orders.
          </p>
          <button type="button" className="wn-btn wn-btn-brand" onClick={onRequireAuth}>
            Sign In / Switch Account
          </button>
        </div>
      </div>
    );
  }

  if (currentUser.role === 'buyer') {
    return (
      <div className="mobile-feed-body">
        <div className="wn-card-light">
          <h3 style={{ margin: 0 }}>Seller Account Required</h3>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted-light)' }}>
            You are signed in as a buyer (<strong>@{currentUser.username}</strong>). Switch to a seller account or register a seller account to host shows and sell products.
          </p>
          <button type="button" className="wn-btn wn-btn-brand" onClick={onRequireAuth}>
            Switch to Seller Account
          </button>
        </div>
      </div>
    );
  }

  const totalRevenueCents = sellerOrders.reduce((acc, o) => acc + o.amountCents, 0);
  const totalPayoutCents = sellerOrders.reduce((acc, o) => acc + o.sellerPayoutCents, 0);

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      title: prodTitle,
      description: prodDesc,
      category: prodCat,
      imageUrl: prodImg || undefined,
      videoUrl: prodVid || undefined,
      priceCents: Math.round(parseFloat(prodPriceDollars) * 100) || 100,
      stock: parseInt(prodStock, 10) || 0,
    };
    if (editingProdId) {
      await api.updateProduct(editingProdId, payload);
      notify(`Updated "${prodTitle}"`);
    } else {
      await api.createProduct(payload);
      notify(`Created "${prodTitle}"`);
    }
    setEditingProdId(null);
    setProdTitle('');
    setProdDesc('');
    setProdImg('');
    setProdVid('');
    await loadData();
  };

  const handleEditProduct = (p: Product) => {
    setEditingProdId(p.id);
    setProdTitle(p.title);
    setProdDesc(p.description);
    setProdCat(p.category);
    setProdPriceDollars(String(Math.round(p.priceCents / 100)));
    setProdStock(String(p.stock));
    setProdImg(p.imageUrl);
    setProdVid(p.videoUrl);
    setTab('products');
  };

  const handleDeleteProduct = async (id: string) => {
    await api.deleteProduct(id);
    notify('Product removed');
    await loadData();
  };

  const handleCreateShow = async (e: React.FormEvent) => {
    e.preventDefault();
    const created = await api.createShow({
      title: showTitle,
      category: showCategory,
      description: showDesc,
      goLiveNow,
    });
    setShowTitle('');
    setShowDesc('');
    setSelectedShowId(created.id);
    notify(`Created show "${created.title}"`);
    await loadData();
  };

  const handleAddListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShowId) return;
    const item = await api.addListing(selectedShowId, {
      productId: importProdId || undefined,
      title: itemTitle || undefined,
      description: 'Queued from Seller Studio',
      saleType,
      startingBidCents: Math.round(parseFloat(startDollars) * 100) || 100,
      bidIncrementCents: 100,
      priceCents: Math.round(parseFloat(binDollars) * 100) || 1000,
      quantity: parseInt(quantity, 10) || 1,
      durationSeconds: parseInt(durationSeconds, 10) || 15,
      suddenDeath,
    });
    setItemTitle('');
    setImportProdId('');
    notify(`Queued "${item.title}"`);
  };

  const handleToggleShow = async (show: Show) => {
    const next = show.status === 'live' ? 'ended' : 'live';
    await api.updateShowStatus(show.id, next);
    await loadData();
  };

  const handleOrderStatus = async (orderId: string, status: OrderStatus) => {
    await api.updateOrderStatus(orderId, status);
    notify(`Order updated to ${status.toUpperCase()}`);
    await loadData();
  };

  return (
    <div className="mobile-feed-body">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900 }}>Seller Studio</h2>
          <div style={{ fontSize: '0.76rem', color: 'var(--muted-light)' }}>
            @{currentUser.username} · Wallet {formatMoney(currentUser.balanceCents)}
          </div>
        </div>
        {feedback && <span className="tag-pill sold">{feedback}</span>}
      </div>

      <div className="cat-scroll" style={{ padding: 0 }}>
        {(['overview', 'products', 'shows', 'orders'] as const).map((t) => (
          <button
            key={t}
            type="button"
            className={`cat-chip ${tab === t ? 'active' : ''}`}
            onClick={() => setTab(t)}
          >
            {t === 'overview' ? 'Dashboard' : t === 'products' ? `Products (${myProducts.length})` : t === 'shows' ? `Shows (${myShows.length})` : `Orders (${sellerOrders.length})`}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <>
          <div className="kpi-grid">
            <div className="kpi-card">
              <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)', fontWeight: 700 }}>GROSS SALES</div>
              <div className="kpi-val">{formatMoney(totalRevenueCents)}</div>
            </div>
            <div className="kpi-card">
              <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)', fontWeight: 700 }}>NET PAYOUTS</div>
              <div className="kpi-val" style={{ color: '#059669' }}>{formatMoney(totalPayoutCents)}</div>
            </div>
            <div className="kpi-card">
              <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)', fontWeight: 700 }}>ACTIVE PRODUCTS</div>
              <div className="kpi-val">{myProducts.length}</div>
            </div>
            <div className="kpi-card">
              <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)', fontWeight: 700 }}>TOTAL ORDERS</div>
              <div className="kpi-val">{sellerOrders.length}</div>
            </div>
          </div>

          <div className="wn-card-light">
            <div style={{ fontWeight: 800 }}>Quick Actions</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="wn-btn wn-btn-brand" onClick={() => setTab('shows')}>
                <Radio size={14} /> Go Live / Schedule Show
              </button>
              <button type="button" className="wn-btn" onClick={() => setTab('products')}>
                <PackagePlus size={14} /> Add Product
              </button>
              <button type="button" className="wn-btn" onClick={() => setTab('orders')}>
                <Truck size={14} /> Ship Orders
              </button>
            </div>
          </div>
        </>
      )}

      {tab === 'products' && (
        <>
          <form className="wn-card-light" onSubmit={handleSaveProduct}>
            <div style={{ fontWeight: 800, fontSize: '0.94rem' }}>
              {editingProdId ? 'Edit Product' : 'Create Product'}
            </div>
            <div className="wn-field">
              <label>Product Title</label>
              <input value={prodTitle} onChange={(e) => setProdTitle(e.target.value)} placeholder="e.g. Pikachu Van Gogh PSA 10" required />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              <div className="wn-field">
                <label>Category</label>
                <select value={prodCat} onChange={(e) => setProdCat(e.target.value)}>
                  <option>Trading Cards</option>
                  <option>Sneakers</option>
                  <option>Vintage</option>
                  <option>Collectibles</option>
                  <option>Electronics</option>
                </select>
              </div>
              <div className="wn-field">
                <label>Price ($)</label>
                <input type="number" min="1" value={prodPriceDollars} onChange={(e) => setProdPriceDollars(e.target.value)} required />
              </div>
              <div className="wn-field">
                <label>Stock</label>
                <input type="number" min="0" value={prodStock} onChange={(e) => setProdStock(e.target.value)} required />
              </div>
            </div>
            <div className="wn-field">
              <label>Description</label>
              <textarea rows={2} value={prodDesc} onChange={(e) => setProdDesc(e.target.value)} placeholder="Condition, grading, shipping info..." />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div className="wn-field">
                <label>Image URL (optional)</label>
                <input value={prodImg} onChange={(e) => setProdImg(e.target.value)} placeholder="https://..." />
              </div>
              <div className="wn-field">
                <label>Reel Video MP4 URL (optional)</label>
                <input value={prodVid} onChange={(e) => setProdVid(e.target.value)} placeholder="https://..." />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="wn-btn wn-btn-brand">
                <Plus size={14} /> {editingProdId ? 'Update Product' : 'Save Product'}
              </button>
              {editingProdId && (
                <button type="button" className="wn-btn" onClick={() => setEditingProdId(null)}>Cancel</button>
              )}
            </div>
          </form>

          <div className="wn-card-light">
            <div style={{ fontWeight: 800 }}>Your Catalog ({myProducts.length})</div>
            {myProducts.map((p) => (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 8, borderTop: '1px solid var(--border-light)' }}>
                <img src={p.imageUrl} alt={p.title} style={{ width: 44, height: 44, borderRadius: 8, objectFit: 'cover' }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{p.title}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--muted-light)' }}>
                    {formatMoney(p.priceCents)} · {p.stock} in stock · {p.category}
                  </div>
                </div>
                <button type="button" className="wn-btn" style={{ padding: '4px 9px', fontSize: '0.72rem' }} onClick={() => handleEditProduct(p)}>Edit</button>
                <button type="button" className="wn-btn" style={{ padding: '4px 7px' }} onClick={() => handleDeleteProduct(p.id)}>
                  <Trash2 size={13} color="#e11d48" />
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'shows' && (
        <>
          <div className="wn-card-light">
            <div style={{ fontWeight: 800 }}>Your Shows ({myShows.length})</div>
            {myShows.map((s) => (
              <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 8, borderTop: '1px solid var(--border-light)' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{s.title}</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)' }}>
                    {s.status.toUpperCase()} · {s.viewerCount} viewers
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 5 }}>
                  <button type="button" className="wn-btn" style={{ padding: '5px 9px', fontSize: '0.72rem' }} onClick={() => handleToggleShow(s)}>
                    {s.status === 'live' ? 'End Show' : 'Go Live'}
                  </button>
                  <Link to={`/shows/${s.id}`} className="wn-btn wn-btn-brand" style={{ padding: '5px 10px', fontSize: '0.72rem' }}>
                    <ExternalLink size={12} /> Studio Room
                  </Link>
                </div>
              </div>
            ))}
          </div>

          <form className="wn-card-light" onSubmit={handleCreateShow}>
            <div style={{ fontWeight: 800 }}>Create / Schedule Live Show</div>
            <div className="wn-field">
              <label>Show Title</label>
              <input value={showTitle} onChange={(e) => setShowTitle(e.target.value)} placeholder="e.g. Late Night Grail Auctions" required />
            </div>
            <div className="wn-field">
              <label>Category</label>
              <select value={showCategory} onChange={(e) => setShowCategory(e.target.value)}>
                <option>Trading Cards</option>
                <option>Sneakers</option>
                <option>Vintage</option>
                <option>Collectibles</option>
                <option>Electronics</option>
              </select>
            </div>
            <div className="wn-field">
              <label>Description</label>
              <textarea rows={2} value={showDesc} onChange={(e) => setShowDesc(e.target.value)} placeholder="Rules, shipping info..." />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: '0.8rem', fontWeight: 600 }}>
              <input type="checkbox" checked={goLiveNow} onChange={(e) => setGoLiveNow(e.target.checked)} />
              Go live immediately
            </label>
            <button type="submit" className="wn-btn wn-btn-brand">Create Show</button>
          </form>

          <form className="wn-card-light" onSubmit={handleAddListing}>
            <div style={{ fontWeight: 800 }}>Queue Auction / BIN Item to Show</div>
            <div className="wn-field">
              <label>Target Show</label>
              <select value={selectedShowId} onChange={(e) => setSelectedShowId(e.target.value)} required>
                <option value="">-- Select show --</option>
                {myShows.map((s) => (
                  <option key={s.id} value={s.id}>{s.title}</option>
                ))}
              </select>
            </div>
            <div className="wn-field">
              <label>Import from Product Catalog (optional)</label>
              <select value={importProdId} onChange={(e) => setImportProdId(e.target.value)}>
                <option value="">-- Custom item --</option>
                {myProducts.map((p) => (
                  <option key={p.id} value={p.id}>{p.title} ({formatMoney(p.priceCents)})</option>
                ))}
              </select>
            </div>
            {!importProdId && (
              <div className="wn-field">
                <label>Item Title</label>
                <input value={itemTitle} onChange={(e) => setItemTitle(e.target.value)} placeholder="Item name" required />
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div className="wn-field">
                <label>Format</label>
                <select value={saleType} onChange={(e) => setSaleType(e.target.value as 'auction' | 'bin')}>
                  <option value="auction">Live Auction</option>
                  <option value="bin">Buy It Now</option>
                </select>
              </div>
              {saleType === 'auction' ? (
                <div className="wn-field">
                  <label>Start Bid ($)</label>
                  <input type="number" min="1" value={startDollars} onChange={(e) => setStartDollars(e.target.value)} />
                </div>
              ) : (
                <div className="wn-field">
                  <label>BIN Price ($)</label>
                  <input type="number" min="1" value={binDollars} onChange={(e) => setBinDollars(e.target.value)} />
                </div>
              )}
            </div>
            {saleType === 'auction' ? (
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <div className="wn-field" style={{ flex: 1 }}>
                  <label>Timer (seconds)</label>
                  <input type="number" min="5" max="120" value={durationSeconds} onChange={(e) => setDurationSeconds(e.target.value)} />
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.78rem', marginTop: 16 }}>
                  <input type="checkbox" checked={suddenDeath} onChange={(e) => setSuddenDeath(e.target.checked)} />
                  Sudden Death
                </label>
              </div>
            ) : (
              <div className="wn-field">
                <label>Quantity</label>
                <input type="number" min="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
              </div>
            )}
            <button type="submit" className="wn-btn wn-btn-dark" disabled={!selectedShowId}>Queue Item</button>
          </form>
        </>
      )}

      {tab === 'orders' && (
        <div className="wn-card-light">
          <div style={{ fontWeight: 800 }}>Order Fulfillment ({sellerOrders.length})</div>
          {sellerOrders.length === 0 ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--muted-light)' }}>No orders yet.</div>
          ) : (
            sellerOrders.map((o) => (
              <div key={o.id} style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 10, borderTop: '1px solid var(--border-light)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.84rem' }}>{o.listingTitle}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--muted-light)' }}>
                      Buyer: @{o.buyerName} · Payout {formatMoney(o.sellerPayoutCents)} · Status: <strong>{o.status.toUpperCase()}</strong>
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(['packed', 'shipped', 'delivered'] as OrderStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`wn-btn ${o.status === st ? 'wn-btn-brand' : ''}`}
                      style={{ padding: '4px 10px', fontSize: '0.72rem' }}
                      onClick={() => handleOrderStatus(o.id, st)}
                    >
                      Mark {st}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
