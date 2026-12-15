import React, { useEffect, useState } from 'react';
import { Flame, Gavel, Pin, ShoppingBag, Zap } from 'lucide-react';
import { Listing, PublicAuctionState, User } from '../types';
import { computeClockOffsetMs, formatAuctionCountdown, formatMoney } from '../lib/api';

interface AuctionStageProps {
  listings: Listing[];
  auction: PublicAuctionState | null;
  pinnedListingId: string | null;
  currentUser: User | null;
  isHost: boolean;
  onStartAuction: (listingId: string) => void;
  onPlaceBid: (maxBidCents: number) => Promise<void>;
  onBuyNow: (listingId: string) => Promise<void>;
  onPinListing: (listingId: string | null) => void;
  onRequireAuth: () => void;
}

export const AuctionStage: React.FC<AuctionStageProps> = ({
  listings,
  auction,
  pinnedListingId,
  currentUser,
  isHost,
  onStartAuction,
  onPlaceBid,
  onBuyNow,
  onPinListing,
  onRequireAuth,
}) => {
  const [nowMs, setNowMs] = useState(Date.now());
  const [customBidDollars, setCustomBidDollars] = useState('');
  const [bidError, setBidError] = useState<string | null>(null);
  const [tab, setTab] = useState<'auction' | 'bin'>('auction');

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 200);
    return () => clearInterval(id);
  }, []);

  const clockOffsetMs = computeClockOffsetMs(auction?.serverNow);
  const { remainingSec, label: countdownLabel } = auction && auction.status === 'live'
    ? formatAuctionCountdown(auction.endsAt, nowMs, clockOffsetMs)
    : { remainingSec: 0, label: '00:00' };
  const isWinning = Boolean(currentUser && auction?.highBidderId === currentUser.id);
  const pinnedListing = listings.find((l) => l.id === pinnedListingId) ?? null;

  const auctionItems = listings.filter((l) => l.saleType === 'auction');
  const binItems = listings.filter((l) => l.saleType === 'bin');

  const submitBid = async (cents: number) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setBidError(null);
    try {
      await onPlaceBid(cents);
    } catch (err) {
      setBidError(err instanceof Error ? err.message : 'Bid rejected');
    }
  };

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Math.round(parseFloat(customBidDollars) * 100);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setBidError('Enter a valid dollar amount.');
      return;
    }
    await submitBid(parsed);
    setCustomBidDollars('');
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
          <Gavel size={16} color="#ffe600" />
          Live Auction & Store
        </span>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className={`cat-pill ${tab === 'auction' ? 'active' : ''}`}
            style={{ padding: '4px 10px', fontSize: '0.78rem' }}
            onClick={() => setTab('auction')}
          >
            Auctions ({auctionItems.length})
          </button>
          <button
            type="button"
            className={`cat-pill ${tab === 'bin' ? 'active' : ''}`}
            style={{ padding: '4px 10px', fontSize: '0.78rem' }}
            onClick={() => setTab('bin')}
          >
            Buy Now ({binItems.length})
          </button>
        </div>
      </div>

      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {auction ? (
          <div className="auction-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <img
                  src={auction.imageUrl}
                  alt={auction.title}
                  style={{ width: 52, height: 52, borderRadius: 10, objectFit: 'cover' }}
                />
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>{auction.title}</div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                    <span className="tag">
                      {auction.suddenDeath ? (
                        <>
                          <Zap size={11} style={{ verticalAlign: 'middle' }} /> Sudden Death
                        </>
                      ) : (
                        <>
                          <Flame size={11} style={{ verticalAlign: 'middle' }} /> Anti-Snipe (+5s)
                        </>
                      )}
                    </span>
                    <span className="tag">{auction.bidCount} bids</span>
                  </div>
                </div>
              </div>

              {auction.status === 'live' ? (
                <div className={`auction-timer ${remainingSec <= 5 ? 'urgent' : ''}`}>
                  {countdownLabel}
                </div>
              ) : (
                <span className="tag sold" style={{ fontSize: '0.82rem', padding: '5px 10px' }}>
                  {auction.winnerName ? 'SOLD' : 'UNSOLD'}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--muted)', fontWeight: 600 }}>
                  {auction.status === 'live' ? 'CURRENT BID' : 'FINAL PRICE'}
                </div>
                <div className="bid-price">{formatMoney(auction.currentBidCents)}</div>
              </div>
              <div style={{ textAlign: 'right', fontSize: '0.84rem' }}>
                {auction.highBidderName ? (
                  <span style={{ color: isWinning ? 'var(--success)' : 'var(--text)', fontWeight: 700 }}>
                    {isWinning ? '★ You are winning!' : `High: @${auction.highBidderName}`}
                  </span>
                ) : (
                  <span style={{ color: 'var(--muted)' }}>No bids yet</span>
                )}
              </div>
            </div>

            {auction.status === 'live' && !isHost && (
              <>
                <div className="quick-bid-row">
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ justifyContent: 'center' }}
                    onClick={() => submitBid(auction.minNextBidCents)}
                  >
                    Bid {formatMoney(auction.minNextBidCents)}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ justifyContent: 'center' }}
                    onClick={() => submitBid(auction.minNextBidCents + 500)}
                  >
                    +$5
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ justifyContent: 'center' }}
                    onClick={() => submitBid(auction.minNextBidCents + 1000)}
                  >
                    +$10
                  </button>
                </div>

                <form onSubmit={handleCustomSubmit} style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="number"
                    step="1"
                    min={Math.ceil(auction.minNextBidCents / 100)}
                    placeholder={`Custom max bid ($${Math.ceil(auction.minNextBidCents / 100)}+)`}
                    value={customBidDollars}
                    onChange={(e) => setCustomBidDollars(e.target.value)}
                    style={{
                      flex: 1,
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      borderRadius: 999,
                      padding: '8px 14px',
                      color: 'var(--text)',
                    }}
                  />
                  <button type="submit" className="btn">
                    Set Max Bid
                  </button>
                </form>
              </>
            )}

            {bidError && (
              <div style={{ color: '#fca5a5', fontSize: '0.82rem', fontWeight: 600 }}>{bidError}</div>
            )}
          </div>
        ) : (
          <div
            style={{
              padding: 16,
              borderRadius: 12,
              border: '1px dashed var(--border)',
              textAlign: 'center',
              color: 'var(--muted)',
              fontSize: '0.88rem',
            }}
          >
            {isHost
              ? 'Select any queued auction below and click "Run Auction" to start!'
              : 'Waiting for the host to start the next live auction...'}
          </div>
        )}

        {pinnedListing && (
          <div
            style={{
              background: 'rgba(59, 130, 246, 0.1)',
              border: '1px solid rgba(59, 130, 246, 0.35)',
              borderRadius: 12,
              padding: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Pin size={15} color="#60a5fa" />
              <div>
                <div style={{ fontSize: '0.72rem', color: '#93c5fd', fontWeight: 700 }}>PINNED ITEM</div>
                <div style={{ fontSize: '0.88rem', fontWeight: 700 }}>{pinnedListing.title}</div>
              </div>
            </div>
            {pinnedListing.saleType === 'bin' && pinnedListing.quantity > 0 && !isHost && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => (currentUser ? onBuyNow(pinnedListing.id) : onRequireAuth())}
              >
                Buy {formatMoney(pinnedListing.priceCents)}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="catalog-list">
        {(tab === 'auction' ? auctionItems : binItems).map((item) => (
          <div key={item.id} className="listing-row">
            <img src={item.imageUrl} alt={item.title} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {item.title}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
                {item.saleType === 'auction'
                  ? `Start ${formatMoney(item.startingBidCents)} • ${item.durationSeconds}s • ${item.suddenDeath ? 'Sudden Death' : 'Anti-Snipe'}`
                  : `${formatMoney(item.priceCents)} • ${item.quantity} left`}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {item.status === 'sold' ? (
                <span className="tag sold">SOLD</span>
              ) : item.status === 'live' ? (
                <span className="tag live">LIVE</span>
              ) : item.saleType === 'auction' ? (
                isHost ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={auction?.status === 'live'}
                    onClick={() => onStartAuction(item.id)}
                  >
                    Run
                  </button>
                ) : (
                  <span className="tag">Queued</span>
                )
              ) : (
                <>
                  {isHost ? (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => onPinListing(pinnedListingId === item.id ? null : item.id)}
                    >
                      <Pin size={13} />
                      {pinnedListingId === item.id ? 'Unpin' : 'Pin'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={item.quantity <= 0}
                      onClick={() => (currentUser ? onBuyNow(item.id) : onRequireAuth())}
                    >
                      <ShoppingBag size={13} />
                      Buy
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
