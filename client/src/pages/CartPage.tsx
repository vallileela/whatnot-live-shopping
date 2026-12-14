import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CreditCard, MapPin, ShieldCheck, ShoppingCart, Trash2 } from 'lucide-react';
import { api, formatMoney, resolveMediaUrl } from '../lib/api';
import { useBackOverlay } from '../lib/backNav';
import { CartItem, IntegrationsStatus, PaymentIntent, ShippingAddress, User } from '../types';

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpaySdk(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

export const CartPage: React.FC<{
  currentUser: User | null;
  onRequireAuth: () => void;
  onRefreshUser: () => void;
  onCartUpdated: () => void;
}> = ({ currentUser, onRequireAuth, onRefreshUser, onCartUpdated }) => {
  const navigate = useNavigate();
  const [items, setItems] = useState<CartItem[]>([]);
  const [addresses, setAddresses] = useState<ShippingAddress[]>([]);
  const [shippingCents, setShippingCents] = useState(499);
  const [integrations, setIntegrations] = useState<IntegrationsStatus | null>(null);
  const [selectedAddrId, setSelectedAddrId] = useState('');
  const [customShippingAddr, setCustomShippingAddr] = useState('');
  const [loading, setLoading] = useState(false);
  const [intent, setIntent] = useState<PaymentIntent | null>(null);
  const [methodLabel, setMethodLabel] = useState('Test Mode · SHOPON Card •••• 4242');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useBackOverlay(Boolean(intent), () => setIntent(null));

  const loadCart = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const [data, addrs, cfg] = await Promise.all([
        api.getCart(),
        api.getAddresses(),
        api.getIntegrations().catch(() => null),
      ]);
      setItems(data);
      setAddresses(addrs);
      if (cfg) {
        setIntegrations(cfg.integrations);
        setShippingCents(cfg.settings.flatShippingCents);
      }
      if (addrs.length > 0 && !selectedAddrId) {
        const def = addrs.find((a) => a.isDefault) ?? addrs[0];
        setSelectedAddrId(def.id);
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser, selectedAddrId]);

  useEffect(() => {
    loadCart();
  }, [loadCart]);

  if (!currentUser) {
    return (
      <div className="mobile-feed-body">
        <div className="wn-card-light">
          <h3 style={{ margin: 0 }}>Shopping Cart</h3>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted-light)' }}>
            Sign in to add products and complete secure checkout.
          </p>
          <button type="button" className="wn-btn wn-btn-brand" onClick={onRequireAuth}>
            Sign In
          </button>
        </div>
      </div>
    );
  }

  const subtotalCents = items.reduce((acc, i) => acc + i.priceCents * i.quantity, 0);
  const totalCents = items.length > 0 ? subtotalCents + shippingCents : 0;

  const updateQty = async (itemId: string, qty: number) => {
    setError(null);
    try {
      const next = await api.updateCartItem(itemId, qty);
      setItems(next);
      onCartUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const removeItem = async (itemId: string) => {
    const next = await api.removeCartItem(itemId);
    setItems(next);
    onCartUpdated();
  };

  const resolveSelectedAddressString = (): string => {
    if (customShippingAddr.trim()) return customShippingAddr.trim();
    const chosen = addresses.find((a) => a.id === selectedAddrId);
    return chosen ? `${chosen.fullName}, ${chosen.line1}, ${chosen.city} ${chosen.state} ${chosen.postalCode}` : '';
  };

  const startCheckout = async () => {
    setError(null);
    setBusy(true);
    try {
      if (methodLabel.startsWith('Razorpay') && integrations?.razorpayConfigured) {
        const sdkOk = await loadRazorpaySdk();
        if (!sdkOk || !window.Razorpay) {
          throw new Error('Could not load Razorpay Checkout SDK.');
        }
        const rzpOrder = await api.createRazorpayOrder();
        const shipAddr = resolveSelectedAddressString();
        const rzp = new window.Razorpay({
          key: rzpOrder.keyId,
          amount: rzpOrder.amount,
          currency: rzpOrder.currency,
          name: 'SHOPON Live Commerce',
          description: `Order for ${items.length} item(s)`,
          order_id: rzpOrder.razorpayOrderId,
          prefill: { name: currentUser.displayName, email: currentUser.email },
          handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
            try {
              await api.verifyRazorpayPayment({
                paymentIntentId: rzpOrder.paymentIntentId,
                razorpayOrderId: resp.razorpay_order_id,
                razorpayPaymentId: resp.razorpay_payment_id,
                razorpaySignature: resp.razorpay_signature,
                shippingAddress: shipAddr,
              });
              setItems([]);
              onCartUpdated();
              onRefreshUser();
              navigate('/orders');
            } catch (verErr) {
              setError(verErr instanceof Error ? verErr.message : 'Payment verification failed');
            }
          },
        });
        rzp.open();
        return;
      }

      const res = await api.createCheckoutIntent(methodLabel);
      setIntent(res.paymentIntent);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout init failed');
    } finally {
      setBusy(false);
    }
  };

  const confirmPayment = async (simulateFailure = false) => {
    if (!intent) return;
    setError(null);
    setBusy(true);
    try {
      await api.confirmCheckout(intent.id, simulateFailure, {
        addressId: selectedAddrId || undefined,
        shippingAddress: customShippingAddr.trim() || undefined,
      });
      setIntent(null);
      setItems([]);
      onCartUpdated();
      onRefreshUser();
      navigate('/orders');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed');
      if (simulateFailure) setIntent(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mobile-feed-body">
      <div className="section-heading">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <ShoppingCart size={16} color="#ff245b" />
          Cart ({items.length})
        </span>
      </div>

      {error && (
        <div className="wn-card-light" style={{ borderColor: '#fca5a5', background: '#fef2f2', color: '#b91c1c', fontSize: '0.82rem', fontWeight: 700 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ color: 'var(--muted-light)' }}>Loading cart...</div>
      ) : items.length === 0 ? (
        <div className="wn-card-light">
          <div style={{ fontSize: '0.86rem', color: 'var(--muted-light)' }}>Your SHOPON cart is empty.</div>
          <Link to="/browse" className="wn-btn wn-btn-brand">Browse Marketplace</Link>
        </div>
      ) : (
        <>
          {items.map((item) => (
            <div key={item.id} className="wn-card-light" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <img
                src={resolveMediaUrl(item.imageUrl)}
                alt={item.title}
                style={{ width: 58, height: 58, borderRadius: 10, objectFit: 'cover' }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: '0.85rem' }}>{item.title}</div>
                {(item.selectedColor || item.selectedSize) && (
                  <div style={{ fontSize: '0.72rem', color: 'var(--brand-accent)', fontWeight: 700 }}>
                    {[item.selectedColor, item.selectedSize].filter(Boolean).join(' · ')}
                  </div>
                )}
                <div style={{ fontSize: '0.74rem', color: 'var(--muted-light)' }}>
                  @{item.sellerName} · {formatMoney(item.priceCents)} each
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                  <button type="button" className="wn-btn" style={{ padding: '2px 9px' }} onClick={() => item.quantity > 1 && updateQty(item.id, item.quantity - 1)}>-</button>
                  <strong style={{ fontSize: '0.84rem' }}>{item.quantity}</strong>
                  <button type="button" className="wn-btn" style={{ padding: '2px 9px' }} onClick={() => updateQty(item.id, item.quantity + 1)}>+</button>
                </div>
              </div>
              <button type="button" className="wn-btn" style={{ padding: '6px 8px' }} onClick={() => removeItem(item.id)}>
                <Trash2 size={14} color="#e11d48" />
              </button>
            </div>
          ))}

          <div className="wn-card-light">
            <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>Order Summary</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem' }}>
              <span>Subtotal</span>
              <span>{formatMoney(subtotalCents)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem' }}>
              <span>Shipping</span>
              <span>{formatMoney(shippingCents)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900, fontSize: '1rem', borderTop: '1px solid var(--border-light)', paddingTop: 8 }}>
              <span>Total</span>
              <span style={{ color: 'var(--brand-accent)' }}>{formatMoney(totalCents)}</span>
            </div>

            <div className="wn-field">
              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <MapPin size={13} /> Shipping Address
                </span>
                <Link to="/profile" style={{ fontSize: '0.72rem', color: 'var(--brand-accent)' }}>Manage Saved</Link>
              </label>
              {addresses.length > 0 ? (
                <select value={selectedAddrId} onChange={(e) => setSelectedAddrId(e.target.value)}>
                  {addresses.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}: {a.fullName}, {a.line1}, {a.city} {a.postalCode}
                    </option>
                  ))}
                  <option value="">Enter a different delivery address...</option>
                </select>
              ) : null}
              {(addresses.length === 0 || !selectedAddrId) && (
                <input
                  value={customShippingAddr}
                  onChange={(e) => setCustomShippingAddr(e.target.value)}
                  placeholder="Full name, street, city, postal code"
                  style={{ marginTop: 6 }}
                />
              )}
            </div>

            <div className="wn-field">
              <label>
                Payment Method {integrations?.razorpayConfigured ? '(Razorpay Live / Test)' : '(Safe Test-Mode Wallet)'}
              </label>
              <select value={methodLabel} onChange={(e) => setMethodLabel(e.target.value)}>
                {integrations?.razorpayConfigured && (
                  <option value="Razorpay · UPI / Cards / NetBanking">Razorpay · UPI / Cards / NetBanking</option>
                )}
                <option value="Test Mode · SHOPON Card •••• 4242">Test Mode · SHOPON Card •••• 4242</option>
                <option value="Test Mode · SHOPON Wallet">
                  Test Mode · SHOPON Wallet ({formatMoney(currentUser.balanceCents)})
                </option>
              </select>
              {integrations && !integrations.razorpayConfigured && (
                <div style={{ fontSize: '0.7rem', color: 'var(--muted-light)', marginTop: 4 }}>
                  Live Razorpay checkout activates automatically once backend <code>RAZORPAY_KEY_ID</code> &amp;{' '}
                  <code>RAZORPAY_KEY_SECRET</code> are configured.
                </div>
              )}
            </div>

            <button type="button" className="wn-btn wn-btn-brand" disabled={busy} onClick={startCheckout} style={{ padding: '11px 14px' }}>
              <CreditCard size={15} />
              {busy ? 'Creating Payment Intent...' : `Proceed to Pay ${formatMoney(totalCents)}`}
            </button>
          </div>
        </>
      )}

      {/* Safe Test-Mode Payment Confirmation Sheet */}
      {intent && (
        <div className="sheet-backdrop" onClick={() => setIntent(null)}>
          <div className="sheet-panel light" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 900, fontSize: '1.05rem' }}>
              <ShieldCheck size={20} color="#16c784" />
              Confirm Test-Mode Payment
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--muted-light)' }}>
              Payment Intent <code>{intent.id}</code> is <strong>pending</strong>. Orders are only marked <strong>paid</strong> once you confirm below.
            </div>
            <div style={{ background: 'var(--surface-light)', padding: 12, borderRadius: 12, fontSize: '0.84rem' }}>
              <div>Method: <strong>{intent.methodLabel}</strong></div>
              <div style={{ marginTop: 4 }}>Charge Total: <strong style={{ color: 'var(--brand-accent)' }}>{formatMoney(intent.amountCents + intent.shippingCents)}</strong></div>
            </div>
            <button type="button" className="wn-btn wn-btn-brand" disabled={busy} onClick={() => confirmPayment(false)} style={{ padding: '11px 14px' }}>
              {busy ? 'Confirming...' : 'Authorize & Complete Order'}
            </button>
            <button type="button" className="wn-btn wn-btn-danger" disabled={busy} onClick={() => confirmPayment(true)}>
              Simulate Card Decline (Verify Unpaid Guard)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
