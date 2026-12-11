import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Bookmark, ShoppingBag, ShoppingCart } from 'lucide-react';
import { api, formatMoney } from '../lib/api';
import { Product, User } from '../types';

export const ProductDetailPage: React.FC<{
  currentUser: User | null;
  onRequireAuth: () => void;
  onCartUpdated: () => void;
}> = ({ currentUser, onRequireAuth, onCartUpdated }) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [product, setProduct] = useState<Product | null>(null);
  const [qty, setQty] = useState(1);
  const [wishlisted, setWishlisted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    api
      .getProduct(id)
      .then((p) => {
        setProduct(p);
        setWishlisted(Boolean(p.wishlisted));
      })
      .catch(() => setProduct(null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="mobile-feed-body">Loading product...</div>;
  if (!product) {
    return (
      <div className="mobile-feed-body">
        <div className="wn-card-light">
          <div>Product not found.</div>
          <Link to="/browse" className="wn-btn wn-btn-brand">Back to Shop</Link>
        </div>
      </div>
    );
  }

  const handleAddToCart = async (goToCart: boolean) => {
    if (!currentUser) return onRequireAuth();
    try {
      await api.addToCart(product.id, qty);
      onCartUpdated();
      if (goToCart) navigate('/cart');
      else setMsg('Added to shopping cart!');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to add');
    }
  };

  const handleWishlist = async () => {
    if (!currentUser) return onRequireAuth();
    const res = await api.toggleWishlist(product.id);
    setWishlisted(res.wishlisted);
  };

  return (
    <div className="mobile-feed-body">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button type="button" className="wn-btn" onClick={() => navigate(-1)}>
          <ArrowLeft size={14} />
          Back
        </button>
        <button type="button" className="wn-btn" onClick={handleWishlist}>
          <Bookmark size={14} color={wishlisted ? '#ff245b' : '#111216'} fill={wishlisted ? '#ff245b' : 'none'} />
          {wishlisted ? 'Saved' : 'Wishlist'}
        </button>
      </div>

      <div className="wn-card-light" style={{ padding: 0, overflow: 'hidden' }}>
        <img
          src={product.imageUrl}
          alt={product.title}
          style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover' }}
        />
        <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="tag-pill">{product.category}</span>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: product.stock > 0 ? '#059669' : '#e11d48' }}>
              {product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
            </span>
          </div>

          <h2 style={{ margin: 0, fontSize: '1.12rem', fontWeight: 900 }}>{product.title}</h2>
          <div style={{ fontSize: '1.35rem', fontWeight: 900, color: 'var(--brand-accent)' }}>
            {formatMoney(product.priceCents)}
          </div>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted-light)', lineHeight: 1.45 }}>
            {product.description}
          </p>

          <Link to={`/sellers/${product.sellerId}`} className="wn-btn" style={{ alignSelf: 'flex-start' }}>
            Sold by @{product.sellerName} →
          </Link>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 4 }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>Qty:</span>
            <button type="button" className="wn-btn" onClick={() => setQty((q) => Math.max(1, q - 1))}>-</button>
            <strong>{qty}</strong>
            <button type="button" className="wn-btn" onClick={() => setQty((q) => Math.min(Math.max(1, product.stock), q + 1))}>+</button>
          </div>

          {msg && <div className="tag-pill sold">{msg}</div>}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              type="button"
              className="wn-btn"
              disabled={product.stock <= 0}
              onClick={() => handleAddToCart(false)}
            >
              <ShoppingCart size={15} />
              Add to Cart
            </button>
            <button
              type="button"
              className="wn-btn wn-btn-brand"
              disabled={product.stock <= 0}
              onClick={() => handleAddToCart(true)}
            >
              <ShoppingBag size={15} />
              Buy Now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
