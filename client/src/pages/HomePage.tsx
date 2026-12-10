import React, { useEffect, useState } from 'react';
import { Flame } from 'lucide-react';
import { api } from '../lib/api';
import { Show } from '../types';
import { ShowCard } from '../components/ShowCard';

const CATEGORIES = ['For You', 'Trading Cards', 'Sneakers', 'Vintage', 'Collectibles', 'Electronics'];

export const HomePage: React.FC<{ searchQuery: string }> = ({ searchQuery }) => {
  const [category, setCategory] = useState('For You');
  const [shows, setShows] = useState<Show[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const apiCat = category === 'For You' ? 'All' : category;
    api
      .getShows(apiCat, searchQuery)
      .then((data) => {
        if (!cancelled) setShows(data);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [category, searchQuery]);

  const liveShows = shows.filter((s) => s.status === 'live');
  const otherShows = shows.filter((s) => s.status !== 'live');

  return (
    <div>
      <div className="cat-scroll">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`cat-chip ${category === cat ? 'active' : ''}`}
            onClick={() => setCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="mobile-feed-body">
        {loading ? (
          <div style={{ color: 'var(--muted-light)', padding: '24px 0', textAlign: 'center', fontSize: '0.86rem' }}>
            Loading shows...
          </div>
        ) : (
          <>
            <div className="section-heading">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Flame size={16} color="#ff293b" />
                Live Now
              </span>
              <span style={{ fontSize: '0.74rem', color: 'var(--muted-light)' }}>
                {liveShows.length} streaming
              </span>
            </div>

            {liveShows.length === 0 ? (
              <div style={{ color: 'var(--muted-light)', fontSize: '0.84rem' }}>
                No live shows match this category right now.
              </div>
            ) : (
              <div className="shows-grid-2">
                {liveShows.map((s) => (
                  <ShowCard key={s.id} show={s} />
                ))}
              </div>
            )}

            {otherShows.length > 0 && (
              <>
                <div className="section-heading" style={{ marginTop: 6 }}>
                  <span>Upcoming Shows</span>
                </div>
                <div className="shows-grid-2">
                  {otherShows.map((s) => (
                    <ShowCard key={s.id} show={s} />
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
};
