import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Film, HelpCircle, ImagePlus, PackagePlus, Play, Plus, Radio, Store, Trash2, Truck, X } from 'lucide-react';
import { api, formatMoney, resolveMediaUrl } from '../lib/api';
import { Order, OrderStatus, Product, ProductQuestion, ProductSpec, Show, User } from '../types';

interface SellerStudioPageProps {
  currentUser: User | null;
  onLogout: () => void;
}

export const SellerStudioPage: React.FC<SellerStudioPageProps> = ({
  currentUser,
  onLogout,
}) => {
  const [tab, setTab] = useState<'overview' | 'products' | 'shows' | 'orders' | 'questions' | 'store'>('overview');
  const [myShows, setMyShows] = useState<Show[]>([]);
  const [myProducts, setMyProducts] = useState<Product[]>([]);
  const [sellerOrders, setSellerOrders] = useState<Order[]>([]);
  const [questions, setQuestions] = useState<ProductQuestion[]>([]);
  const [shiprocketConfigured, setShiprocketConfigured] = useState(false);
  const [carrierDrafts, setCarrierDrafts] = useState<Record<string, string>>({});
  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, string>>({});
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [storeName, setStoreName] = useState(currentUser?.storeName || currentUser?.displayName || '');
  const [storeLocation, setStoreLocation] = useState(currentUser?.storeLocation || '');
  const [shippingPolicy, setShippingPolicy] = useState(currentUser?.shippingPolicy || '');
  const [selectedShowId, setSelectedShowId] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create Product Form
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [prodTitle, setProdTitle] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodCat, setProdCat] = useState('Trading Cards');
  const [prodPriceDollars, setProdPriceDollars] = useState('25');
  const [prodStock, setProdStock] = useState('5');
  const [prodColors, setProdColors] = useState('');
  const [prodSizes, setProdSizes] = useState('');
  const [prodSpecsText, setProdSpecsText] = useState('');
  const [prodStatus, setProdStatus] = useState<'published' | 'draft'>('published');
  const [prodImg, setProdImg] = useState('');
  const [prodGallery, setProdGallery] = useState<string[]>([]);
  const [prodVid, setProdVid] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [videoUploadPct, setVideoUploadPct] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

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
    const [allShows, products, orders, qs, cfg] = await Promise.all([
      api.getShows(),
      api.getProducts({ sellerId: currentUser.id, includeDrafts: true }),
      api.getOrders({ sellerId: currentUser.id }),
      currentUser.role === 'seller' || currentUser.role === 'admin'
        ? api.getSellerQuestions().catch(() => [] as ProductQuestion[])
        : Promise.resolve([] as ProductQuestion[]),
      api.getIntegrations().catch(() => null),
    ]);
    const mine = allShows.filter((s) => s.sellerId === currentUser.id);
    setMyShows(mine);
    setMyProducts(products);
    setSellerOrders(orders);
    setQuestions(qs);
    if (cfg) setShiprocketConfigured(cfg.integrations.shiprocketConfigured);
    if (!selectedShowId && mine.length > 0) {
      setSelectedShowId(mine[0].id);
    }
  }, [currentUser, selectedShowId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!currentUser) {
    return null;
  }

  if (currentUser.role === 'buyer') {
    return (
      <div className="mobile-feed-body">
        <div className="wn-card-light">
          <h3 style={{ margin: 0 }}>Seller Dashboard Restricted</h3>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted-light)' }}>
            You are signed in as a buyer (<strong>@{currentUser.username}</strong>). Buyer and Seller dashboards are separated. Log out and sign in or register with a seller account to manage products and host shows.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="wn-btn wn-btn-brand" onClick={onLogout}>
              Log Out & Sign In as Seller
            </button>
            <Link to="/" className="wn-btn">
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const totalRevenueCents = sellerOrders.reduce((acc, o) => acc + o.amountCents, 0);
  const totalPayoutCents = sellerOrders.reduce((acc, o) => acc + o.sellerPayoutCents, 0);

  const handleImageFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError(null);
    setUploadingImg(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of Array.from(files)) {
        const res = await api.uploadMedia(file);
        uploadedUrls.push(res.url);
      }
      if (!prodImg && uploadedUrls[0]) {
        setProdImg(uploadedUrls[0]);
        setProdGallery((prev) => [...prev, ...uploadedUrls.slice(1)]);
      } else {
        setProdGallery((prev) => [...prev, ...uploadedUrls]);
      }
      notify(`Uploaded ${uploadedUrls.length} image(s)`);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleVideoFile = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setUploadError(null);
    setVideoUploadPct(0);
    try {
      const res = await api.uploadMedia(file, (pct) => setVideoUploadPct(pct));
      setProdVid(res.url);
      notify('Uploaded MP4 demo video!');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Video upload failed');
    } finally {
      setVideoUploadPct(null);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const colors = prodColors.split(',').map((s) => s.trim()).filter(Boolean);
    const sizes = prodSizes.split(',').map((s) => s.trim()).filter(Boolean);
    const specs: ProductSpec[] = prodSpecsText
      .split(/\r?\n/)
      .map((line) => {
        const idx = line.indexOf(':');
        if (idx <= 0) return null;
        const label = line.slice(0, idx).trim();
        const value = line.slice(idx + 1).trim();
        return label && value ? { label, value } : null;
      })
      .filter((x): x is ProductSpec => x !== null);

    const payload = {
      title: prodTitle,
      description: prodDesc,
      category: prodCat,
      imageUrl: prodImg || prodGallery[0] || undefined,
      videoUrl: prodVid || undefined,
      mediaUrls: prodGallery,
      colors,
      sizes,
      specs,
      status: prodStatus,
      priceCents: Math.round(parseFloat(prodPriceDollars) * 100) || 100,
      stock: parseInt(prodStock, 10) || 0,
    };
    if (editingProdId) {
      await api.updateProduct(editingProdId, payload);
      notify(`Updated "${prodTitle}"`);
    } else {
      await api.createProduct(payload);
      notify(prodStatus === 'draft' ? `Saved draft "${prodTitle}"` : `Published "${prodTitle}"`);
    }
    setEditingProdId(null);
    setProdTitle('');
    setProdDesc('');
    setProdColors('');
    setProdSizes('');
    setProdSpecsText('');
    setProdStatus('published');
    setProdImg('');
    setProdGallery([]);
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
    setProdColors((p.colors ?? []).join(', '));
    setProdSizes((p.sizes ?? []).join(', '));
    setProdSpecsText((p.specs ?? []).map((s) => `${s.label}: ${s.value}`).join('\n'));
    setProdStatus(p.status === 'draft' ? 'draft' : 'published');
    setProdImg(p.imageUrl);
    setProdGallery(p.mediaUrls ?? []);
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
        {(['overview', 'products', 'shows', 'orders', 'questions', 'store'] as const).map((t) => (
          <button
            key={t}
            type="button"
            className={`cat-chip ${tab === t ? 'active' : ''}`}
            onClick={() => {
              setTab(t);
              void loadData();
            }}
          >
            {t === 'overview'
              ? 'Dashboard'
              : t === 'products'
              ? `Products (${myProducts.length})`
              : t === 'shows'
              ? `Shows (${myShows.length})`
              : t === 'orders'
              ? `Orders (${sellerOrders.length})`
              : t === 'questions'
              ? `Q&A (${questions.filter((q) => !q.answer).length})`
              : 'Store'}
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
                  <option>Electronics</option>
                  <option>Watches</option>
                  <option>Fashion</option>
                  <option>Gaming</option>
                  <option>Trading Cards</option>
                  <option>Sneakers</option>
                  <option>Vintage</option>
                  <option>Collectibles</option>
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
                <label>Colours (comma-separated)</label>
                <input value={prodColors} onChange={(e) => setProdColors(e.target.value)} placeholder="Black, White, Red" />
              </div>
              <div className="wn-field">
                <label>Sizes (comma-separated)</label>
                <input value={prodSizes} onChange={(e) => setProdSizes(e.target.value)} placeholder="S, M, L or US 10" />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 8 }}>
              <div className="wn-field">
                <label>Specifications (Label: Value per line)</label>
                <textarea rows={2} value={prodSpecsText} onChange={(e) => setProdSpecsText(e.target.value)} placeholder={"Condition: Brand New\nMaterial: 100% Cotton"} />
              </div>
              <div className="wn-field">
                <label htmlFor="prod-status-select">Listing Status</label>
                <select id="prod-status-select" value={prodStatus} onChange={(e) => setProdStatus(e.target.value as 'published' | 'draft')}>
                  <option value="published">Published</option>
                  <option value="draft">Save as Draft</option>
                </select>
              </div>
            </div>
            {uploadError && (
              <div style={{ color: '#e11d48', fontSize: '0.78rem', fontWeight: 700 }}>{uploadError}</div>
            )}

            {/* Device Image Upload + Gallery Preview */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 10, borderRadius: 12, background: 'var(--surface-light)', border: '1px solid var(--border-light)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 800 }}>Product Images</span>
                <label className="wn-btn" style={{ padding: '5px 10px', fontSize: '0.74rem', cursor: 'pointer' }}>
                  <ImagePlus size={13} />
                  {uploadingImg ? 'Uploading...' : 'Upload Images'}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    style={{ display: 'none' }}
                    onChange={(e) => handleImageFiles(e.target.files)}
                  />
                </label>
              </div>
              <input
                value={prodImg}
                onChange={(e) => setProdImg(e.target.value)}
                placeholder="Or paste cover image URL (https://...)"
                style={{ background: '#fff', border: '1px solid var(--border-light)', borderRadius: 8, padding: '7px 9px', fontSize: '0.78rem' }}
              />
              {(prodImg || prodGallery.length > 0) && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                  {[...(prodImg ? [prodImg] : []), ...prodGallery].map((url, idx) => (
                    <div key={`${url}-${idx}`} style={{ position: 'relative' }}>
                      <img
                        src={resolveMediaUrl(url)}
                        alt="preview"
                        style={{ width: 54, height: 54, borderRadius: 8, objectFit: 'cover', border: idx === 0 ? '2px solid var(--brand-accent)' : '1px solid var(--border-light)' }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (idx === 0 && prodImg) {
                            const next = prodGallery[0] || '';
                            setProdImg(next);
                            setProdGallery((g) => g.slice(1));
                          } else {
                            const gIdx = prodImg ? idx - 1 : idx;
                            setProdGallery((g) => g.filter((_, i) => i !== gIdx));
                          }
                        }}
                        style={{ position: 'absolute', top: -5, right: -5, width: 18, height: 18, borderRadius: 999, border: 'none', background: '#111216', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}
                      >
                        <X size={10} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Device MP4 Video Upload + Preview */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 10, borderRadius: 12, background: 'var(--surface-light)', border: '1px solid var(--border-light)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 800 }}>Demonstration Video (MP4)</span>
                <label className="wn-btn wn-btn-brand" style={{ padding: '5px 10px', fontSize: '0.74rem', cursor: 'pointer' }}>
                  <Film size={13} />
                  {videoUploadPct !== null ? `Uploading ${videoUploadPct}%` : 'Upload MP4 Video'}
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    style={{ display: 'none' }}
                    onChange={(e) => handleVideoFile(e.target.files)}
                  />
                </label>
              </div>
              {videoUploadPct !== null && (
                <div style={{ height: 6, background: '#e5e7eb', borderRadius: 999, overflow: 'hidden' }}>
                  <div style={{ width: `${videoUploadPct}%`, height: '100%', background: 'var(--brand-gradient)' }} />
                </div>
              )}
              <input
                value={prodVid}
                onChange={(e) => setProdVid(e.target.value)}
                placeholder="Uploaded path or video URL (https://...)"
                style={{ background: '#fff', border: '1px solid var(--border-light)', borderRadius: 8, padding: '7px 9px', fontSize: '0.78rem' }}
              />
              {prodVid && (
                <div style={{ position: 'relative', borderRadius: 10, overflow: 'hidden', background: '#0b0c10' }}>
                  <video
                    src={resolveMediaUrl(prodVid)}
                    controls
                    playsInline
                    preload="metadata"
                    style={{ width: '100%', maxHeight: 190, display: 'block' }}
                  />
                  <button
                    type="button"
                    className="wn-btn"
                    onClick={() => setProdVid('')}
                    style={{ position: 'absolute', top: 6, right: 6, padding: '3px 8px', fontSize: '0.7rem' }}
                  >
                    Remove Video
                  </button>
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="wn-btn wn-btn-brand" disabled={uploadingImg || videoUploadPct !== null}>
                <Plus size={14} /> {editingProdId ? 'Update Product' : 'Save Product'}
              </button>
              {editingProdId && (
                <button
                  type="button"
                  className="wn-btn"
                  onClick={() => {
                    setEditingProdId(null);
                    setProdImg('');
                    setProdGallery([]);
                    setProdVid('');
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="wn-card-light">
            <div style={{ fontWeight: 800 }}>Your Catalog ({myProducts.length})</div>
            {myProducts.map((p) => (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 8, borderTop: '1px solid var(--border-light)' }}>
                <div style={{ position: 'relative', width: 44, height: 44, flexShrink: 0 }}>
                  <img src={resolveMediaUrl(p.imageUrl)} alt={p.title} style={{ width: 44, height: 44, borderRadius: 8, objectFit: 'cover' }} />
                  {p.videoUrl && (
                    <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(0,0,0,0.35)', borderRadius: 8 }}>
                      <Play size={14} color="#fff" fill="#fff" />
                    </span>
                  )}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{p.title}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--muted-light)' }}>
                    {formatMoney(p.priceCents)} · {p.stock} in stock · {p.category}
                    {p.status === 'draft' && <span className="tag-pill" style={{ marginLeft: 6, background: '#fef3c7', color: '#b45309' }}>DRAFT</span>}
                    {p.videoUrl && <span className="tag-pill live" style={{ marginLeft: 6 }}>▶ Video</span>}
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
                <option>Electronics</option>
                <option>Watches</option>
                <option>Fashion</option>
                <option>Gaming</option>
                <option>Trading Cards</option>
                <option>Sneakers</option>
                <option>Vintage</option>
                <option>Collectibles</option>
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
                  {(['processing', 'packed', 'shipped', 'delivered'] as OrderStatus[]).map((st) => (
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
                  {o.status !== 'cancelled' && o.status !== 'refunded' && o.status !== 'delivered' && (
                    <button
                      type="button"
                      className="wn-btn"
                      style={{ padding: '4px 10px', fontSize: '0.72rem', color: '#e11d48' }}
                      onClick={async () => {
                        await api.cancelOrder(o.id, 'Refunded by seller');
                        notify('Order refunded');
                        await loadData();
                      }}
                    >
                      Refund
                    </button>
                  )}
                </div>
                {o.status !== 'cancelled' && o.status !== 'refunded' && o.status !== 'delivered' && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                      value={carrierDrafts[o.id] || ''}
                      onChange={(e) => setCarrierDrafts((d) => ({ ...d, [o.id]: e.target.value }))}
                      placeholder="Courier (e.g. Delhivery / BlueDart)"
                      style={{ flex: 1, minWidth: 130, background: 'var(--surface-light)', border: '1px solid var(--border-light)', borderRadius: 8, padding: '6px 8px', fontSize: '16px' }}
                    />
                    <input
                      value={trackingDrafts[o.id] || ''}
                      onChange={(e) => setTrackingDrafts((d) => ({ ...d, [o.id]: e.target.value }))}
                      placeholder="Actual Tracking / AWB #"
                      style={{ flex: 1, minWidth: 130, background: 'var(--surface-light)', border: '1px solid var(--border-light)', borderRadius: 8, padding: '6px 8px', fontSize: '16px' }}
                    />
                    <button
                      type="button"
                      className="wn-btn wn-btn-dark"
                      style={{ padding: '6px 10px', fontSize: '0.72rem' }}
                      onClick={async () => {
                        try {
                          await api.createShipment(o.id, {
                            provider: 'manual',
                            carrierName: carrierDrafts[o.id] || '',
                            trackingNumber: trackingDrafts[o.id] || '',
                          });
                          notify('Shipment & real tracking saved!');
                          await loadData();
                        } catch (err) {
                          notify(err instanceof Error ? err.message : 'Enter courier & tracking number');
                        }
                      }}
                    >
                      Save Shipment
                    </button>
                    {shiprocketConfigured && (
                      <button
                        type="button"
                        className="wn-btn wn-btn-brand"
                        style={{ padding: '6px 10px', fontSize: '0.72rem' }}
                        onClick={async () => {
                          try {
                            await api.createShipment(o.id, { provider: 'shiprocket' });
                            notify('Dispatched via Shiprocket!');
                            await loadData();
                          } catch (err) {
                            notify(err instanceof Error ? err.message : 'Shiprocket dispatch failed');
                          }
                        }}
                      >
                        Ship with Shiprocket
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'questions' && (
        <div className="wn-card-light">
          <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
            <HelpCircle size={15} color="#ff245b" />
            Customer Product Questions ({questions.length})
          </div>
          {questions.length === 0 ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--muted-light)' }}>No buyer questions yet.</div>
          ) : (
            questions.map((q) => (
              <div key={q.id} style={{ borderTop: '1px solid var(--border-light)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: '0.74rem', color: 'var(--muted-light)' }}>
                  Product: <strong>{q.productTitle || q.productId}</strong> · From @{q.buyerName}
                </div>
                <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>Q: {q.question}</div>
                {q.answer ? (
                  <div style={{ fontSize: '0.8rem', color: '#059669' }}>
                    <strong>Answered:</strong> {q.answer}
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      value={answerDrafts[q.id] || ''}
                      onChange={(e) => setAnswerDrafts((d) => ({ ...d, [q.id]: e.target.value }))}
                      placeholder="Write your reply..."
                      style={{ flex: 1, background: 'var(--surface-light)', border: '1px solid var(--border-light)', borderRadius: 8, padding: '6px 10px', fontSize: '16px' }}
                    />
                    <button
                      type="button"
                      className="wn-btn wn-btn-brand"
                      onClick={async () => {
                        const ans = (answerDrafts[q.id] || '').trim();
                        if (!ans) return;
                        await api.answerProductQuestion(q.id, ans);
                        notify('Reply sent to buyer!');
                        await loadData();
                      }}
                    >
                      Reply
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'store' && (
        <form
          className="wn-card-light"
          onSubmit={async (e) => {
            e.preventDefault();
            await api.updateMe({ storeName, storeLocation, shippingPolicy });
            notify('Store profile updated!');
          }}
        >
          <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Store size={15} color="#ff245b" />
            Storefront Profile
          </div>
          <div className="wn-field">
            <label htmlFor="studio-store-name">Store Name</label>
            <input id="studio-store-name" value={storeName} onChange={(e) => setStoreName(e.target.value)} required />
          </div>
          <div className="wn-field">
            <label htmlFor="studio-store-location">Location</label>
            <input id="studio-store-location" value={storeLocation} onChange={(e) => setStoreLocation(e.target.value)} placeholder="e.g. Austin, TX" />
          </div>
          <div className="wn-field">
            <label>Shipping Policy</label>
            <textarea rows={2} value={shippingPolicy} onChange={(e) => setShippingPolicy(e.target.value)} />
          </div>
          <button type="submit" className="wn-btn wn-btn-brand" style={{ alignSelf: 'flex-start' }}>
            Save Store Info
          </button>
        </form>
      )}
    </div>
  );
};
