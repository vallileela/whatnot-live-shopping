import { Router } from 'express';
import { db, mapOrderRow } from '../db.js';
import { AuthedRequest, requireAuth } from '../middleware/auth.js';
import { pushNotification } from '../services/notifications.js';
import { OrderStatus } from '../types.js';

export const ordersRouter = Router();

ordersRouter.get('/', (req, res) => {
  const buyerId = typeof req.query.buyerId === 'string' ? req.query.buyerId : '';
  const sellerId = typeof req.query.sellerId === 'string' ? req.query.sellerId : '';

  let rows: Array<Record<string, unknown>>;
  if (buyerId) {
    rows = db
      .prepare('SELECT * FROM orders WHERE buyer_id = ? ORDER BY created_at DESC')
      .all(buyerId) as Array<Record<string, unknown>>;
  } else if (sellerId) {
    rows = db
      .prepare('SELECT * FROM orders WHERE seller_id = ? ORDER BY created_at DESC')
      .all(sellerId) as Array<Record<string, unknown>>;
  } else {
    rows = db
      .prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 100')
      .all() as Array<Record<string, unknown>>;
  }

  res.json(rows.map(mapOrderRow));
});

ordersRouter.get('/:id', requireAuth, (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!row) return res.status(404).json({ error: 'Order not found' });
  const order = mapOrderRow(row);
  if (order.buyerId !== req.user!.id && order.sellerId !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden' });
  }
  res.json(order);
});

ordersRouter.patch('/:id/status', requireAuth, (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!row) return res.status(404).json({ error: 'Order not found' });

  const order = mapOrderRow(row);
  if (order.sellerId !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Only the seller or admin can update shipping status.' });
  }

  const nextStatus = String(req.body?.status ?? '') as OrderStatus;
  if (!['paid', 'processing', 'packed', 'shipped', 'delivered'].includes(nextStatus)) {
    return res.status(400).json({ error: 'Invalid status. Use processing, packed, shipped, or delivered.' });
  }

  const trackingNumber =
    req.body?.trackingNumber !== undefined
      ? String(req.body.trackingNumber).trim() || null
      : order.trackingNumber || (nextStatus === 'shipped' ? `SHP-${order.id.slice(0, 8).toUpperCase()}` : null);

  db.prepare('UPDATE orders SET status = ?, tracking_number = ?, updated_at = ? WHERE id = ?').run(
    nextStatus,
    trackingNumber,
    Date.now(),
    order.id,
  );

  pushNotification({
    userId: order.buyerId,
    type: 'shipping',
    title: `Order ${nextStatus.toUpperCase()}`,
    body: `"${order.listingTitle}" is now ${nextStatus}${trackingNumber ? ` (Tracking: ${trackingNumber})` : ''}.`,
    link: '/orders',
  });

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>;
  res.json(mapOrderRow(updated));
});

ordersRouter.post('/:id/cancel', requireAuth, (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!row) return res.status(404).json({ error: 'Order not found' });

  const order = mapOrderRow(row);
  const isBuyer = order.buyerId === req.user!.id;
  const isSeller = order.sellerId === req.user!.id;
  const isAdmin = req.user!.role === 'admin';

  if (!isBuyer && !isSeller && !isAdmin) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (order.status === 'cancelled' || order.status === 'refunded') {
    return res.status(400).json({ error: 'Order has already been cancelled/refunded.' });
  }
  if (isBuyer && !isSeller && !isAdmin && (order.status === 'shipped' || order.status === 'delivered')) {
    return res.status(400).json({ error: 'Orders already shipped cannot be cancelled by buyer; request seller/admin assistance.' });
  }

  const nextStatus: OrderStatus = isSeller || isAdmin ? 'refunded' : 'cancelled';
  const reason =
    String(req.body?.reason ?? '').trim().slice(0, 200) ||
    (isBuyer ? 'Cancelled by buyer before dispatch' : 'Refunded by seller/admin');

  db.exec('BEGIN');
  try {
    db.prepare('UPDATE orders SET status = ?, refund_reason = ?, updated_at = ? WHERE id = ?').run(
      nextStatus,
      reason,
      Date.now(),
      order.id,
    );
    const refundTotal = order.amountCents + order.shippingCents;
    db.prepare('UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?').run(refundTotal, order.buyerId);
    db.prepare('UPDATE users SET balance_cents = MAX(0, balance_cents - ?) WHERE id = ?').run(
      order.sellerPayoutCents,
      order.sellerId,
    );
    // Restore product stock cleanly when ordered directly from product catalog
    if (order.showId === 'catalog-checkout') {
      db.prepare('UPDATE products SET stock = stock + 1 WHERE id = ?').run(order.listingId);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Refund failed' });
  }

  pushNotification({
    userId: order.buyerId,
    type: 'order',
    title: `Order ${nextStatus.toUpperCase()}`,
    body: `"${order.listingTitle}" was ${nextStatus}. ${reason}`,
    link: '/orders',
  });
  pushNotification({
    userId: order.sellerId,
    type: 'order',
    title: `Order ${nextStatus.toUpperCase()}`,
    body: `Order for "${order.listingTitle}" marked ${nextStatus}.`,
    link: '/studio',
  });

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>;
  res.json(mapOrderRow(updated));
});

ordersRouter.post('/:id/ship', requireAuth, (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!row) return res.status(404).json({ error: 'Order not found' });
  const order = mapOrderRow(row);
  if (order.sellerId !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Only the seller can mark this order shipped.' });
  }

  const tracking = `SHP-${order.id.slice(0, 8).toUpperCase()}`;
  db.prepare("UPDATE orders SET status = 'shipped', tracking_number = COALESCE(tracking_number, ?), updated_at = ? WHERE id = ?").run(
    tracking,
    Date.now(),
    order.id,
  );

  pushNotification({
    userId: order.buyerId,
    type: 'shipping',
    title: 'Order Shipped!',
    body: `"${order.listingTitle}" has shipped (Tracking: ${tracking}).`,
    link: '/orders',
  });

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>;
  res.json(mapOrderRow(updated));
});

ordersRouter.post('/:id/cancel', requireAuth, (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!row) return res.status(404).json({ error: 'Order not found' });

  const order = mapOrderRow(row);
  const isBuyer = order.buyerId === req.user!.id;
  const isSeller = order.sellerId === req.user!.id;
  const isAdmin = req.user!.role === 'admin';

  if (!isBuyer && !isSeller && !isAdmin) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (order.status === 'cancelled' || order.status === 'refunded') {
    return res.status(400).json({ error: 'Order has already been cancelled/refunded.' });
  }
  if (isBuyer && !isSeller && !isAdmin && (order.status === 'shipped' || order.status === 'delivered')) {
    return res.status(400).json({ error: 'Orders already shipped cannot be cancelled by buyer; request seller/admin assistance.' });
  }

  const nextStatus: OrderStatus = isSeller || isAdmin ? 'refunded' : 'cancelled';
  const reason =
    String(req.body?.reason ?? '').trim().slice(0, 200) ||
    (isBuyer ? 'Cancelled by buyer before dispatch' : 'Refunded by seller/admin');

  db.exec('BEGIN');
  try {
    db.prepare('UPDATE orders SET status = ?, refund_reason = ?, updated_at = ? WHERE id = ?').run(
      nextStatus,
      reason,
      Date.now(),
      order.id,
    );
    const refundTotal = order.amountCents + order.shippingCents;
    db.prepare('UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?').run(refundTotal, order.buyerId);
    db.prepare('UPDATE users SET balance_cents = MAX(0, balance_cents - ?) WHERE id = ?').run(
      order.sellerPayoutCents,
      order.sellerId,
    );
    // Restore product stock cleanly when ordered directly from product catalog
    if (order.showId === 'catalog-checkout') {
      db.prepare('UPDATE products SET stock = stock + 1 WHERE id = ?').run(order.listingId);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Refund failed' });
  }

  pushNotification({
    userId: order.buyerId,
    type: 'order',
    title: `Order ${nextStatus.toUpperCase()}`,
    body: `"${order.listingTitle}" was ${nextStatus}. ${reason}`,
    link: '/orders',
  });
  pushNotification({
    userId: order.sellerId,
    type: 'order',
    title: `Order ${nextStatus.toUpperCase()}`,
    body: `Order for "${order.listingTitle}" marked ${nextStatus}.`,
    link: '/studio',
  });

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>;
  res.json(mapOrderRow(updated));
});
