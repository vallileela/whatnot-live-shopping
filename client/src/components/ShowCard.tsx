import React from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, Eye } from 'lucide-react';
import { Show } from '../types';
import { formatMoney } from '../lib/api';

export const ShowCard: React.FC<{ show: Show }> = ({ show }) => {
  const initial = show.sellerName.slice(0, 1).toUpperCase();

  return (
    <Link to={`/shows/${show.id}`} className="wn-show-card">
      <div className="wn-card-media">
        <img src={show.thumbnailUrl} alt={show.title} loading="lazy" />
        <div className="wn-card-top">
          {show.status === 'live' ? (
            <span className="pill-live">
              ● LIVE · <Eye size={10} /> {show.viewerCount}
            </span>
          ) : (
            <span className="pill-upcoming">
              {show.status === 'upcoming' ? 'UPCOMING' : 'ENDED'}
            </span>
          )}
        </div>

        {show.activeAuction && show.activeAuction.status === 'live' && (
          <div className="wn-card-bid-overlay">
            <span>Live Bid</span>
            <span style={{ color: '#ffe600' }}>
              {formatMoney(show.activeAuction.currentBidCents)}
            </span>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <div className="wn-seller-line">
          <span
            className="avatar-circle"
            style={{ width: 18, height: 18, fontSize: '0.62rem', background: '#ff245b' }}
          >
            {initial}
          </span>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {show.sellerName}
          </span>
          <BadgeCheck size={13} color="#3b82f6" />
        </div>

        <div className="wn-card-title">{show.title}</div>
        <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)', fontWeight: 600 }}>
          {show.category}
        </div>
      </div>
    </Link>
  );
};
