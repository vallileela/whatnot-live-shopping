import React, { useState } from 'react';
import { Pin, Play, ShoppingBag, X } from 'lucide-react';
import { Listing } from '../types';
import { formatMoney } from '../lib/api';

interface StoreSheetProps {
  listings: Listing[];
  pinnedListingId: string | null;
  hasLiveAuction: boolean;
  isHost: boolean;
  onStartAuction: (listingId: string) => void;
  onBuyNow: (listingId: string) => Promise<void>;
  onPinListing: (listingId: string | null) => void;
  onClose: () => void;
}

export const StoreSheet: React.FC<StoreSheetProps> = ({
  listings,
  pinnedListingId,
  hasLiveAuction,
  isHost,
  onStartAuction,
  onBuyNow,
  onPinListing,
  onClose,
}) => {
  const [tab, setTab] = useState<'auction' | 'bin' | 'sold'>('auction');

  const items = listings.filter((l) => {
    if (tab === 'sold') return l.status === 'sold' || l.status === 'unsold';
    return l.saleType === tab && l.status !== 'sold';
  });

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontWeight: 800, fontSize: '1rem' }}>Show Shop ({listings.length})</div>
          <button type="button" className="room-icon-btn" onClick={onClose} style={{ width: 28, height: 28 }}>
            <X size={15} />
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          {(['auction', 'bin', 'sold'] as const).map((t) => (
            <button
              key={t}
              type="button"
              className="wn-btn"
              onClick={() => setTab(t)}
              style={{
                padding: '6px 12px',
                fontSize: '0.76rem',
                background: tab === t ? 'var(--accent)' : 'rgba(255,255,255,0.08)',
                borderColor: tab === t ? 'var(--accent)' : 'rgba(255,255,255,0.14)',
                color: tab === t ? '#111216' : '#ffffff',
              }}
            >
              {t === 'auction' ? 'Auctions' : t === 'bin' ? 'Buy Now' : 'Sold'}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {items.length === 0 ? (
            <div style={{ color: '#94a3b8', fontSize: '0.84rem', padding: '16px 0', textAlign: 'center' }}>
              No items in this tab.
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: 12,
                  padding: 9,
                }}
              >
                <img
                  src={item.imageUrl}
                  alt={item.title}
                  style={{ width: 48, height: 48, borderRadius: 9, objectFit: 'cover' }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.84rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {item.title}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginTop: 2 }}>
                    {item.saleType === 'auction'
                      ? `Start ${formatMoney(item.startingBidCents)} · ${item.durationSeconds}s · ${item.suddenDeath ? 'Sudden Death' : 'Anti-Snipe'}`
                      : `${formatMoney(item.priceCents)} · ${item.quantity} left`}
                  </div>
                </div>

                {item.status === 'sold' ? (
                  <span className="tag-pill sold">SOLD</span>
                ) : item.status === 'live' ? (
                  <span className="tag-pill live">LIVE</span>
                ) : item.saleType === 'auction' ? (
                  isHost ? (
                    <button
                      type="button"
                      className="wn-btn wn-btn-yellow"
                      disabled={hasLiveAuction}
                      onClick={() => {
                        onStartAuction(item.id);
                        onClose();
                      }}
                      style={{ padding: '6px 11px', fontSize: '0.74rem' }}
                    >
                      <Play size={12} />
                      Run
                    </button>
                  ) : (
                    <span className="tag-pill" style={{ background: 'rgba(255,255,255,0.12)', color: '#cbd5e1' }}>
                      Queued
                    </span>
                  )
                ) : isHost ? (
                  <button
                    type="button"
                    className="wn-btn"
                    onClick={() => onPinListing(pinnedListingId === item.id ? null : item.id)}
                    style={{
                      padding: '6px 10px',
                      fontSize: '0.74rem',
                      background: 'rgba(255,255,255,0.12)',
                      borderColor: 'rgba(255,255,255,0.2)',
                      color: '#fff',
                    }}
                  >
                    <Pin size={12} />
                    {pinnedListingId === item.id ? 'Unpin' : 'Pin'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="wn-btn wn-btn-yellow"
                    disabled={item.quantity <= 0}
                    onClick={() => onBuyNow(item.id)}
                    style={{ padding: '6px 11px', fontSize: '0.74rem' }}
                  >
                    <ShoppingBag size={12} />
                    Buy
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
