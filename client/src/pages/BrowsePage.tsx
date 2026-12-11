import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flame, Play, ShoppingBag } from 'lucide-react';
import { api, formatMoney, resolveMediaUrl } from '../lib/api';
import { Product, Show, User } from '../types';
import { ShowCard } from '../components/ShowCard';

const CATEGORIES = ['For You', 'Electronics', 'Watches', 'Fashion', 'Gaming', 'Trading Cards', 'Sneakers', 'Vintage', 'Collectibles'];

export const BrowsePage: React.FC<{
  searchQuery: string;
  currentUser: User | null;
  onRequireAuth: () => void;
  onCartUpdated: () => void;
}> = ({ searchQuery, currentUser, onRequireAuth, onCartUpdated }) => {
  const [category, setCategory] = useState('For You');
  const [shows, setShows] = useState<Show[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const apiCat = category === 'For You' ? 'All' : category;
    Promise.all([
      api.getShows(apiCat, searchQuery).catch(() => []),
      api.getProducts({ category: apiCat, q: searchQuery }).catch(() => []),
    ])
      .then(([s, p]) => {
        if (cancelled) return;
        setShows(s);
        setProducts(p);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [category, searchQuery]);

  const handleAdd = async (productId: string) => {
    if (!currentUser) return onRequireAuth();
    try {
      await api.addToCart(productId, 1);
      onCartUpdated();
      setToast('Added to cart!');
      setTimeout(() => setToast(null), 2000);
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Failed');
      setTimeout(() => setToast(null), 2500);
    }
  };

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
        {toast && <span className="tag-pill sold" style={{ alignSelf: 'center' }}>{toast}</span>}

        {loading ? (
          <div style={{ color: 'var(--muted-light)', textAlign: 'center', padding: 24 }}>Loading SHOPON marketplace...</div>
        ) : (
          <>
            <div className="section-heading">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Flame size={16} color="#ff245b" />
                Live & Upcoming Shows ({shows.length})
              </span>
            </div>

            {shows.length === 0 ? (
              <div style={{ fontSize: '0.84rem', color: 'var(--muted-light)' }}>No matching shows.</div>
            ) : (
              <div className="shows-grid-2">
                {shows.map((s) => (
                  <ShowCard key={s.id} show={s} />
                ))}
              </div>
            )}

            <div className="section-heading" style={{ marginTop: 6 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <ShoppingBag size={16} color="#ff245b" />
                Marketplace Products ({products.length})
              </span>
            </div>

            {products.length === 0 ? (
              <div style={{ fontSize: '0.84rem', color: 'var(--muted-light)' }}>No products match this filter.</div>
            ) : (
              <div className="shows-grid-2">
                {products.map((p) => (
                  <div key={p.id} className="wn-card-light" style={{ padding: 10, gap: 7 }}>
                    <Link to={`/products/${p.id}`} style={{ position: 'relative', display: 'block' }}>
                      <img
                        src={resolveMediaUrl(p.imageUrl)}
                        alt={p.title}
                        style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', borderRadius: 10, display: 'block' }}
                      />
                      {p.videoUrl && (
                        <span
                          style={{
                            position: 'absolute',
                            top: '50%',
                            left: '50%',
                            transform: 'translate(-50%, -50%)',
                            width: 38,
                            height: 38,
                            borderRadius: 999,
                            background: 'rgba(0,0,0,0.55)',
                            border: '1.5px solid rgba(255,255,255,0.8)',
                            display: 'grid',
                            placeItems: 'center',
                          }}
                        >
                          <Play size={16} color="#fff" fill="#fff" />
                        </span>
                      )}
                    </Link>
                    <Link to={`/products/${p.id}`} className="wn-card-title">
                      {p.title}
                    </Link>
                    <div style={{ fontSize: '0.72rem', color: 'var(--muted-light)' }}>
                      @{p.sellerName} · {p.stock} left
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto' }}>
                      <strong style={{ fontSize: '0.92rem' }}>{formatMoney(p.priceCents)}</strong>
                      <button
                        type="button"
                        className="wn-btn wn-btn-brand"
                        style={{ padding: '5px 10px', fontSize: '0.72rem' }}
                        disabled={p.stock <= 0}
                        onClick={() => handleAdd(p.id)}
                      >
                        {p.stock > 0 ? 'Add' : 'Sold Out'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
