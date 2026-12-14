import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db, getPlatformSettings, mapAddressRow, mapPaymentIntentRow, recordSuspiciousEvent } from '../db.js';
import { AuthedRequest, requireAuth } from '../middleware/auth.js';
import { createOrderRecord } from '../realtime/socketHandlers.js';
import { pushNotification } from '../services/notifications.js';
import {
  createRazorpayOrder,
  getRazorpayPublicKeyId,
  isRazorpayConfigured,
  verifyRazorpaySignature,
} from '../services/payments.js';
import { isShiprocketConfigured } from '../services/shipping.js';
import { isCloudinaryConfigured } from '../services/mediaStorage.js';
import { videoProvider } from '../services/videoProvider.js';
import { CartItem, Order } from '../types.js';

export const cartRouter = Router();

cartRouter.get('/config/integrations', (_req, res) => {
  res.json({
    integrations: {
      livekitConfigured: videoProvider.isConfigured(),
      razorpayConfigured: isRazorpayConfigured(),
      razorpayKeyId: getRazorpayPublicKeyId(),
      shiprocketConfigured: isShiprocketConfigured(),
      cloudinaryConfigured: isCloudinaryConfigured(),
      smtpConfigured: Boolean(process.env.SMTP_HOST?.trim()),
    },
    settings: getPlatformSettings(),
  });
});

function getUserCart(userId: string): CartItem[] {
  const rows = db
    .prepare(`
      SELECT c.id, c.user_id, c.product_id, c.quantity, c.selected_color, c.selected_size,
             p.title, p.image_url, p.price_cents, p.stock, p.seller_id, p.seller_name
      FROM cart_items c
      JOIN products p ON p.id = c.product_id
      WHERE c.user_id = ? AND p.is_active = 1
      ORDER BY c.created_at DESC
    `)
    .all(userId) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    productId: String(r.product_id),
    title: String(r.title),
    imageUrl: String(r.image_url),
    priceCents: Number(r.price_cents),
    quantity: Number(r.quantity),
    stock: Number(r.stock),
    sellerId: String(r.seller_id),
    sellerName: String(r.seller_name),
    selectedColor: String(r.selected_color || ''),
    selectedSize: String(r.selected_size || ''),
  }));
}

// Saved Shipping Addresses
cartRouter.get('/addresses', requireAuth, (req: AuthedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC')
    .all(req.user!.id) as Array<Record<string, unknown>>;
  res.json(rows.map(mapAddressRow));
});

cartRouter.post('/addresses', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const label = String(req.body?.label ?? 'Home').trim().slice(0, 30) || 'Home';
  const fullName = String(req.body?.fullName ?? user.displayName).trim().slice(0, 80);
  const phone = String(req.body?.phone ?? '').trim().slice(0, 30);
  const line1 = String(req.body?.line1 ?? '').trim().slice(0, 140);
  const city = String(req.body?.city ?? '').trim().slice(0, 60);
  const state = String(req.body?.state ?? '').trim().slice(0, 60);
  const postalCode = String(req.body?.postalCode ?? '').trim().slice(0, 24);
  const country = String(req.body?.country ?? 'US').trim().slice(0, 40) || 'US';
  const isDefault = Boolean(req.body?.isDefault);

  if (!fullName || !line1 || !city || !postalCode) {
    return res.status(400).json({ error: 'Name, street address, city, and postal code are required.' });
  }

  const countRow = db.prepare('SELECT COUNT(*) AS c FROM addresses WHERE user_id = ?').get(user.id) as { c: number };
  const markDefault = isDefault || countRow.c === 0 ? 1 : 0;
  if (markDefault) {
    db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(user.id);
  }

  const id = `addr-${uuidv4().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO addresses (id, user_id, label, full_name, phone, line1, city, state, postal_code, country, is_default, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, user.id, label, fullName, phone, line1, city, state, postalCode, country, markDefault, Date.now());

  const created = db.prepare('SELECT * FROM addresses WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(201).json(mapAddressRow(created));
});

cartRouter.patch('/addresses/:id/default', requireAuth, (req: AuthedRequest, res) => {
  const addrId = String(req.params.id);
  const existing = db
    .prepare('SELECT id FROM addresses WHERE id = ? AND user_id = ?')
    .get(addrId, req.user!.id);
  if (!existing) return res.status(404).json({ error: 'Address not found' });

  db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(req.user!.id);
  db.prepare('UPDATE addresses SET is_default = 1 WHERE id = ?').run(addrId);
  res.json({ ok: true });
});

cartRouter.delete('/addresses/:id', requireAuth, (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').run(String(req.params.id), req.user!.id);
  res.json({ ok: true });
});

cartRouter.get('/cart', requireAuth, (req: AuthedRequest, res) => {
  res.json(getUserCart(req.user!.id));
});

cartRouter.post('/cart', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const productId = String(req.body?.productId ?? '');
  const qty = Math.max(1, Number(req.body?.quantity ?? 1));
  const selectedColor = String(req.body?.selectedColor ?? '').trim().slice(0, 40);
  const selectedSize = String(req.body?.selectedSize ?? '').trim().slice(0, 30);

  const prod = db.prepare('SELECT * FROM products WHERE id = ? AND is_active = 1').get(productId) as
    | Record<string, unknown>
    | undefined;
  if (!prod) return res.status(404).json({ error: 'Product not found.' });
  if (String(prod.seller_id) === user.id) {
    return res.status(400).json({ error: 'You cannot add your own product to cart.' });
  }
  const stock = Number(prod.stock);
  if (stock < qty) {
    return res.status(400).json({ error: 'Not enough stock available.' });
  }

  const existing = db
    .prepare('SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ?')
    .get(user.id, productId) as { id: string; quantity: number } | undefined;

  if (existing) {
    const nextQty = Math.min(stock, existing.quantity + qty);
    db.prepare(
      'UPDATE cart_items SET quantity = ?, selected_color = COALESCE(NULLIF(?, \'\'), selected_color), selected_size = COALESCE(NULLIF(?, \'\'), selected_size) WHERE id = ?',
    ).run(nextQty, selectedColor, selectedSize, existing.id);
  } else {
    db.prepare(
      'INSERT INTO cart_items (id, user_id, product_id, quantity, selected_color, selected_size, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(uuidv4(), user.id, productId, qty, selectedColor, selectedSize, Date.now());
  }

  res.status(201).json(getUserCart(user.id));
});

cartRouter.patch('/cart/:itemId', requireAuth, (req: AuthedRequest, res) => {
  const itemId = String(req.params.itemId);
  const qty = Number(req.body?.quantity);
  if (!Number.isInteger(qty) || qty < 1) {
    return res.status(400).json({ error: 'Quantity must be >= 1.' });
  }
  const item = db
    .prepare('SELECT c.id, p.stock FROM cart_items c JOIN products p ON p.id = c.product_id WHERE c.id = ? AND c.user_id = ?')
    .get(itemId, req.user!.id) as { id: string; stock: number } | undefined;
  if (!item) return res.status(404).json({ error: 'Cart item not found.' });
  if (qty > item.stock) return res.status(400).json({ error: `Only ${item.stock} left in stock.` });

  db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(qty, item.id);
  res.json(getUserCart(req.user!.id));
});

cartRouter.delete('/cart/:itemId', requireAuth, (req: AuthedRequest, res) => {
  const itemId = String(req.params.itemId);
  db.prepare('DELETE FROM cart_items WHERE id = ? AND user_id = ?').run(itemId, req.user!.id);
  res.json(getUserCart(req.user!.id));
});

/**
 * Step 1 of Checkout: Creates a pending PaymentIntent after validating stock & wallet balance.
 */
cartRouter.post('/checkout/intent', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const items = getUserCart(user.id);
  if (items.length === 0) {
    return res.status(400).json({ error: 'Your cart is empty.' });
  }

  for (const item of items) {
    if (item.stock < item.quantity) {
      return res.status(400).json({ error: `"${item.title}" only has ${item.stock} left in stock.` });
    }
  }

  const subtotalCents = items.reduce((acc, i) => acc + i.priceCents * i.quantity, 0);
  const shippingCents = getPlatformSettings().flatShippingCents;
  const totalCents = subtotalCents + shippingCents;
  const methodLabel = String(req.body?.methodLabel || 'Test Mode · SHOPON Wallet / Card •••• 4242');

  if (user.balanceCents < totalCents) {
    return res.status(400).json({ error: 'Insufficient wallet balance. Top up in Profile first.' });
  }

  const intentId = `pi_${uuidv4().slice(0, 12)}`;
  db.prepare(`
    INSERT INTO payment_intents (id, user_id, amount_cents, shipping_cents, status, method_label, provider, created_at)
    VALUES (?, ?, ?, ?, 'pending', ?, 'wallet_test', ?)
  `).run(intentId, user.id, subtotalCents, shippingCents, methodLabel, Date.now());

  const row = db.prepare('SELECT * FROM payment_intents WHERE id = ?').get(intentId) as Record<string, unknown>;
  res.status(201).json({
    paymentIntent: mapPaymentIntentRow(row),
    items,
    totalCents,
    mode: 'test_mode',
  });
});

cartRouter.post('/payments/razorpay/order', requireAuth, async (req: AuthedRequest, res) => {
  if (!isRazorpayConfigured()) {
    return res.status(503).json({
      error: 'Razorpay credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured on this server.',
      code: 'RAZORPAY_NOT_CONFIGURED',
    });
  }
  const user = req.user!;
  const items = getUserCart(user.id);
  if (items.length === 0) return res.status(400).json({ error: 'Your cart is empty.' });

  const subtotalCents = items.reduce((acc, i) => acc + i.priceCents * i.quantity, 0);
  const shippingCents = getPlatformSettings().flatShippingCents;
  const totalCents = subtotalCents + shippingCents;
  const intentId = `pi_${uuidv4().slice(0, 12)}`;

  try {
    const rzpOrder = await createRazorpayOrder({
      amountPaise: totalCents,
      receipt: intentId,
      currency: 'INR',
    });
    db.prepare(`
      INSERT INTO payment_intents (id, user_id, amount_cents, shipping_cents, status, method_label, provider, provider_order_id, created_at)
      VALUES (?, ?, ?, ?, 'pending', 'Razorpay Checkout', 'razorpay', ?, ?)
    `).run(intentId, user.id, subtotalCents, shippingCents, rzpOrder.id, Date.now());

    return res.status(201).json({
      paymentIntentId: intentId,
      razorpayOrderId: rzpOrder.id,
      keyId: rzpOrder.keyId,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
    });
  } catch (err) {
    return res.status(502).json({ error: err instanceof Error ? err.message : 'Razorpay order failed' });
  }
});

cartRouter.post('/payments/razorpay/verify', requireAuth, (req: AuthedRequest, res) => {
  if (!isRazorpayConfigured()) {
    return res.status(503).json({ error: 'Razorpay not configured.', code: 'RAZORPAY_NOT_CONFIGURED' });
  }
  const user = req.user!;
  const paymentIntentId = String(req.body?.paymentIntentId ?? '');
  const razorpayOrderId = String(req.body?.razorpayOrderId ?? '');
  const razorpayPaymentId = String(req.body?.razorpayPaymentId ?? '');
  const razorpaySignature = String(req.body?.razorpaySignature ?? '');
  const shippingAddress = String(req.body?.shippingAddress ?? '').trim().slice(0, 260);

  const piRow = db
    .prepare("SELECT * FROM payment_intents WHERE id = ? AND user_id = ? AND provider = 'razorpay'")
    .get(paymentIntentId, user.id) as Record<string, unknown> | undefined;
  if (!piRow) return res.status(404).json({ error: 'Razorpay payment intent not found.' });
  const pi = mapPaymentIntentRow(piRow);
  if (pi.status !== 'pending') return res.status(400).json({ error: `Payment intent already ${pi.status}.` });

  if (
    pi.providerOrderId !== razorpayOrderId ||
    !verifyRazorpaySignature({ orderId: razorpayOrderId, paymentId: razorpayPaymentId, signature: razorpaySignature })
  ) {
    db.prepare("UPDATE payment_intents SET status = 'failed' WHERE id = ?").run(pi.id);
    recordSuspiciousEvent({
      userId: user.id,
      username: user.username,
      eventType: 'razorpay_signature_invalid',
      severity: 'high',
      details: `Invalid Razorpay signature on intent ${pi.id}.`,
    });
    return res.status(400).json({ error: 'Payment signature verification failed. Order was NOT created.' });
  }

  const items = getUserCart(user.id);
  if (items.length === 0) return res.status(400).json({ error: 'Cart is empty.' });

  const createdOrders: Order[] = [];
  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const dec = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?').run(item.quantity, item.productId, item.quantity);
    if (dec.changes === 0) return res.status(409).json({ error: `Insufficient stock for "${item.title}".` });
    const selectedVariant = [item.selectedColor, item.selectedSize].filter(Boolean).join(' / ');
    createdOrders.push(
      createOrderRecord({
        showId: 'catalog-checkout',
        showTitle: 'SHOPON Marketplace (Razorpay)',
        listingId: item.productId,
        listingTitle: item.quantity > 1 ? `${item.title} (x${item.quantity})` : item.title,
        buyerId: user.id,
        buyerName: user.username,
        sellerId: item.sellerId,
        sellerName: item.sellerName,
        saleType: 'bin',
        amountCents: item.priceCents * item.quantity,
        shippingCents: idx === 0 ? pi.shippingCents : 0,
        paymentIntentId: pi.id,
        shippingAddress,
        selectedVariant,
        chargeBuyerWallet: false,
      }),
    );
  }

  db.prepare("UPDATE payment_intents SET status = 'confirmed', provider_payment_id = ? WHERE id = ?").run(razorpayPaymentId, pi.id);
  db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(user.id);
  res.json({ confirmed: true, paymentIntentId: pi.id, orders: createdOrders });
});

/**
 * Step 2 of Checkout: Confirms payment intent and atomically creates paid orders + decrements stock.
 */
cartRouter.post('/checkout/confirm', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const paymentIntentId = String(req.body?.paymentIntentId ?? '');
  const simulateFailure = Boolean(req.body?.simulateFailure);
  const explicitAddress = String(req.body?.shippingAddress ?? '').trim().slice(0, 260);
  const addressId = req.body?.addressId ? String(req.body.addressId) : '';

  const piRow = db
    .prepare('SELECT * FROM payment_intents WHERE id = ? AND user_id = ?')
    .get(paymentIntentId, user.id) as Record<string, unknown> | undefined;

  if (!piRow) return res.status(404).json({ error: 'Payment intent not found.' });
  const pi = mapPaymentIntentRow(piRow);
  if (pi.status !== 'pending') {
    return res.status(400).json({ error: `Payment intent is already ${pi.status}.` });
  }

  if (simulateFailure) {
    db.prepare("UPDATE payment_intents SET status = 'failed' WHERE id = ?").run(pi.id);
    recordSuspiciousEvent({
      userId: user.id,
      username: user.username,
      eventType: 'payment_declined',
      severity: 'low',
      details: `Payment intent ${pi.id} declined during checkout.`,
    });
    return res.status(402).json({ error: 'Payment authorization failed (simulated decline). Order not created.' });
  }

  let resolvedAddress = explicitAddress;
  if (!resolvedAddress) {
    const addrRow = (
      addressId
        ? db.prepare('SELECT * FROM addresses WHERE id = ? AND user_id = ?').get(addressId, user.id)
        : db.prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC LIMIT 1').get(user.id)
    ) as Record<string, unknown> | undefined;
    if (addrRow) {
      const a = mapAddressRow(addrRow);
      resolvedAddress = `${a.fullName}, ${a.line1}, ${a.city} ${a.state} ${a.postalCode} (${a.country})`;
    }
  }

  const items = getUserCart(user.id);
  if (items.length === 0) {
    return res.status(400).json({ error: 'Cart is empty.' });
  }

  const createdOrders: Order[] = [];
  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const dec = db
      .prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?')
      .run(item.quantity, item.productId, item.quantity);

    if (dec.changes === 0) {
      return res.status(409).json({ error: `Insufficient stock for "${item.title}".` });
    }

    const variantParts = [item.selectedColor, item.selectedSize].filter(Boolean);
    const selectedVariant = variantParts.join(' / ');

    const order = createOrderRecord({
      showId: 'catalog-checkout',
      showTitle: 'SHOPON Marketplace',
      listingId: item.productId,
      listingTitle: item.quantity > 1 ? `${item.title} (x${item.quantity})` : item.title,
      buyerId: user.id,
      buyerName: user.username,
      sellerId: item.sellerId,
      sellerName: item.sellerName,
      saleType: 'bin',
      amountCents: item.priceCents * item.quantity,
      shippingCents: idx === 0 ? pi.shippingCents : 0,
      paymentIntentId: pi.id,
      shippingAddress: resolvedAddress,
      selectedVariant,
    });
    createdOrders.push(order);

    pushNotification({
      userId: item.sellerId,
      type: 'order',
      title: 'New Order Received!',
      body: `@${user.username} ordered "${item.title}" (x${item.quantity}).`,
      link: '/studio',
    });
  }

  db.prepare("UPDATE payment_intents SET status = 'confirmed' WHERE id = ?").run(pi.id);
  db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(user.id);

  pushNotification({
    userId: user.id,
    type: 'order',
    title: 'Order Confirmed!',
    body: `Payment confirmed for ${createdOrders.length} item(s).`,
    link: '/orders',
  });

  res.json({
    confirmed: true,
    paymentIntentId: pi.id,
    orders: createdOrders,
  });
});
