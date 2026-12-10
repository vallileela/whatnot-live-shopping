import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Plus, Radio, Truck } from 'lucide-react';
import { api, formatMoney } from '../lib/api';
import { Order, Show, User } from '../types';

interface SellerStudioPageProps {
  currentUser: User | null;
  onRequireAuth: () => void;
}

export const SellerStudioPage: React.FC<SellerStudioPageProps> = ({
  currentUser,
  onRequireAuth,
}) => {
  const [myShows, setMyShows] = useState<Show[]>([]);
  const [sellerOrders, setSellerOrders] = useState<Order[]>([]);
  const [selectedShowId, setSelectedShowId] = useState('');

  const [showTitle, setShowTitle] = useState('');
  const [showCategory, setShowCategory] = useState('Trading Cards');
  const [showDesc, setShowDesc] = useState('');
  const [goLiveNow, setGoLiveNow] = useState(true);

  const [itemTitle, setItemTitle] = useState('');
  const [saleType, setSaleType] = useState<'auction' | 'bin'>('auction');
  const [startDollars, setStartDollars] = useState('5');
  const [binDollars, setBinDollars] = useState('25');
  const [durationSeconds, setDurationSeconds] = useState('15');
  const [suddenDeath, setSuddenDeath] = useState(false);
  const [quantity, setQuantity] = useState('3');
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = async () => {
    if (!currentUser) return;
    const [allShows, orders] = await Promise.all([
      api.getShows(),
      api.getOrders({ sellerId: currentUser.id }),
    ]);
    const mine = allShows.filter((s) => s.sellerId === currentUser.id);
    setMyShows(mine);
    setSellerOrders(orders);
    if (!selectedShowId && mine.length > 0) {
      setSelectedShowId(mine[0].id);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);

  if (!currentUser) {
    return (
      <div className="mobile-feed-body">
        <div className="wn-card-light">
          <h3 style={{ margin: 0 }}>Seller Hub</h3>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted-light)' }}>
            Sign in (try <strong>@cardvault_live</strong> or <strong>@kicks_plug_nyc</strong>) to host live shows and run auctions.
          </p>
          <button type="button" className="wn-btn wn-btn-yellow" onClick={onRequireAuth}>
            Sign In / Switch Account
          </button>
        </div>
      </div>
    );
  }

  const handleCreateShow = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const created = await api.createShow({
      sellerId: currentUser.id,
      title: showTitle,
      category: showCategory,
      description: showDesc,
      goLiveNow,
    });
    setShowTitle('');
    setShowDesc('');
    setSelectedShowId(created.id);
    setFeedback(`Created "${created.title}"`);
    await loadData();
  };

  const handleAddListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShowId) return;
    setFeedback(null);
    const item = await api.addListing(selectedShowId, {
      userId: currentUser.id,
      title: itemTitle,
      description: 'Added from Seller Hub',
      saleType,
      startingBidCents: Math.round(parseFloat(startDollars) * 100) || 100,
      bidIncrementCents: 100,
      priceCents: Math.round(parseFloat(binDollars) * 100) || 1000,
      quantity: parseInt(quantity, 10) || 1,
      durationSeconds: parseInt(durationSeconds, 10) || 15,
      suddenDeath,
    });
    setItemTitle('');
    setFeedback(`Added "${item.title}"`);
  };

  const handleToggleStatus = async (show: Show) => {
    const next = show.status === 'live' ? 'ended' : 'live';
    await api.updateShowStatus(show.id, currentUser.id, next);
    await loadData();
  };

  const handleShip = async (orderId: string) => {
    await api.shipOrder(orderId, currentUser.id);
    await loadData();
  };

  return (
    <div className="mobile-feed-body">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900 }}>Seller Hub</h2>
          <div style={{ fontSize: '0.76rem', color: 'var(--muted-light)' }}>
            @{currentUser.username} · Balance {formatMoney(currentUser.balanceCents)}
          </div>
        </div>
        {feedback && <span className="tag-pill sold">{feedback}</span>}
      </div>

      {/* My Shows */}
      <div className="wn-card-light">
        <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>Your Shows ({myShows.length})</div>
        {myShows.length === 0 ? (
          <div style={{ fontSize: '0.8rem', color: 'var(--muted-light)' }}>No shows yet—create one below!</div>
        ) : (
          myShows.map((s) => (
            <div
              key={s.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                padding: '8px 0',
                borderTop: '1px solid var(--border-light)',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: '0.82rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {s.title}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)' }}>
                  {s.status.toUpperCase()} · {s.viewerCount} watching
                </div>
              </div>
              <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                <button type="button" className="wn-btn" style={{ padding: '5px 9px', fontSize: '0.72rem' }} onClick={() => handleToggleStatus(s)}>
                  {s.status === 'live' ? 'End' : 'Live'}
                </button>
                <Link to={`/shows/${s.id}`} className="wn-btn wn-btn-yellow" style={{ padding: '5px 9px', fontSize: '0.72rem' }}>
                  <ExternalLink size={12} />
                  Open
                </Link>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create Show */}
      <form className="wn-card-light" onSubmit={handleCreateShow}>
        <div style={{ fontWeight: 800, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: 6 }}>
          <Radio size={15} color="#ff293b" />
          Schedule / Start Show
        </div>
        <div className="wn-field">
          <label>Title</label>
          <input value={showTitle} onChange={(e) => setShowTitle(e.target.value)} placeholder="e.g. $1 Start Grail Slabs" required />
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
          <textarea rows={2} value={showDesc} onChange={(e) => setShowDesc(e.target.value)} placeholder="Shipping & break details..." />
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: '0.8rem', fontWeight: 600 }}>
          <input type="checkbox" checked={goLiveNow} onChange={(e) => setGoLiveNow(e.target.checked)} />
          Go live immediately
        </label>
        <button type="submit" className="wn-btn wn-btn-yellow">
          <Plus size={14} />
          Create Show
        </button>
      </form>

      {/* Add Item */}
      <form className="wn-card-light" onSubmit={handleAddListing}>
        <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>Add Item to Show</div>
        <div className="wn-field">
          <label>Show</label>
          <select value={selectedShowId} onChange={(e) => setSelectedShowId(e.target.value)} required>
            <option value="">-- Select show --</option>
            {myShows.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </div>
        <div className="wn-field">
          <label>Item Name</label>
          <input value={itemTitle} onChange={(e) => setItemTitle(e.target.value)} placeholder="e.g. Umbreon VMAX Alt Art" required />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div className="wn-field">
            <label>Format</label>
            <select value={saleType} onChange={(e) => setSaleType(e.target.value as 'auction' | 'bin')}>
              <option value="auction">Auction</option>
              <option value="bin">Buy Now</option>
            </select>
          </div>
          {saleType === 'auction' ? (
            <div className="wn-field">
              <label>Start ($)</label>
              <input type="number" min="1" value={startDollars} onChange={(e) => setStartDollars(e.target.value)} />
            </div>
          ) : (
            <div className="wn-field">
              <label>Price ($)</label>
              <input type="number" min="1" value={binDollars} onChange={(e) => setBinDollars(e.target.value)} />
            </div>
          )}
        </div>
        {saleType === 'auction' ? (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <div className="wn-field" style={{ flex: 1 }}>
              <label>Timer (sec)</label>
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
        <button type="submit" className="wn-btn wn-btn-dark" disabled={!selectedShowId}>
          Add to Catalog
        </button>
      </form>

      {/* Sales */}
      <div className="wn-card-light">
        <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>Sales & Payouts ({sellerOrders.length})</div>
        {sellerOrders.length === 0 ? (
          <div style={{ fontSize: '0.8rem', color: 'var(--muted-light)' }}>No orders yet.</div>
        ) : (
          sellerOrders.map((o) => (
            <div
              key={o.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                paddingTop: 8,
                borderTop: '1px solid var(--border-light)',
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>{o.listingTitle}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)' }}>
                  @{o.buyerName} · Payout {formatMoney(o.sellerPayoutCents)}
                </div>
              </div>
              {o.status === 'paid' ? (
                <button type="button" className="wn-btn wn-btn-yellow" style={{ padding: '5px 9px', fontSize: '0.72rem' }} onClick={() => handleShip(o.id)}>
                  <Truck size={12} />
                  Ship
                </button>
              ) : (
                <span className="tag-pill sold">Shipped</span>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
