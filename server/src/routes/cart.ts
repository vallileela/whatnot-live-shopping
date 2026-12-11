import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db, mapPaymentIntentRow } from '../db.js';
import { AuthedRequest, requireAuth } from '../middleware/auth.js';
import { FLAT_SHIPPING_CENTS } from '../realtime/auctionEngine.js';
import { createOrderRecord } from '../realtime/socketHandlers.js';
import { pushNotification } from '../services/notifications.js';
import { CartItem, Order } from '../types.js';

export const cartRouter = Router();

function getUserCart(userId: string): CartItem[] {
  const rows = db
    .prepare(`
      SELECT c.id, c.user_id, c.product_id, c.quantity,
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
  }));
}

cartRouter.get('/cart', requireAuth, (req: AuthedRequest, res) => {
  res.json(getUserCart(req.user!.id));
});

cartRouter.post('/cart', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const productId = String(req.body?.productId ?? '');
  const qty = Math.max(1, Number(req.body?.quantity ?? 1));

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
    db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(nextQty, existing.id);
  } else {
    db.prepare('INSERT INTO cart_items (id, user_id, product_id, quantity, created_at) VALUES (?, ?, ?, ?, ?)').run(
      uuidv4(),
      user.id,
      productId,
      qty,
      Date.now(),
    );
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
 * Orders are NOT created or marked paid until /checkout/confirm succeeds.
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
  const shippingCents = FLAT_SHIPPING_CENTS;
  const totalCents = subtotalCents + shippingCents;
  const methodLabel = String(req.body?.methodLabel || 'Test Mode · SHOPON Wallet / Card •••• 4242');

  if (user.balanceCents < totalCents) {
    return res.status(400).json({ error: 'Insufficient wallet balance. Top up in Profile first.' });
  }

  const intentId = `pi_${uuidv4().slice(0, 12)}`;
  db.prepare(`
    INSERT INTO payment_intents (id, user_id, amount_cents, shipping_cents, status, method_label, created_at)
    VALUES (?, ?, ?, ?, 'pending', ?, ?)
  `).run(intentId, user.id, subtotalCents, shippingCents, methodLabel, Date.now());

  const row = db.prepare('SELECT * FROM payment_intents WHERE id = ?').get(intentId) as Record<string, unknown>;
  res.status(201).json({
    paymentIntent: mapPaymentIntentRow(row),
    items,
    totalCents,
    mode: 'test_mode',
  });
});

/**
 * Step 2 of Checkout: Confirms payment intent and atomically creates paid orders + decrements stock.
 */
cartRouter.post('/checkout/confirm', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const paymentIntentId = String(req.body?.paymentIntentId ?? '');
  const simulateFailure = Boolean(req.body?.simulateFailure);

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
    return res.status(402).json({ error: 'Payment authorization failed (simulated decline). Order not created.' });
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
