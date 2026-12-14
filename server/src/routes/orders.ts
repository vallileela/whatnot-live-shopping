import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db, mapOrderRow, mapShipmentRow } from '../db.js';
import { AuthedRequest, requireAuth } from '../middleware/auth.js';
import { pushNotification } from '../services/notifications.js';
import {
  createShiprocketShipment,
  fetchShiprocketTracking,
  isShiprocketConfigured,
} from '../services/shipping.js';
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

  // Never fabricate fake tracking numbers: preserve existing tracking or save real courier tracking entered by seller
  const trackingNumber =
    req.body?.trackingNumber !== undefined
      ? String(req.body.trackingNumber).trim() || null
      : order.trackingNumber || null;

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

/**
 * Creates a real courier shipment (via Shiprocket if configured, or actual courier + tracking entered by the seller).
 */
ordersRouter.post('/:id/shipments', requireAuth, async (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!row) return res.status(404).json({ error: 'Order not found' });

  const order = mapOrderRow(row);
  if (order.sellerId !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Only the seller or admin can create shipments.' });
  }

  const mode = req.body?.provider === 'shiprocket' ? 'shiprocket' : 'manual';
  const now = Date.now();

  if (mode === 'shiprocket') {
    if (!isShiprocketConfigured()) {
      return res.status(503).json({
        error: 'Shiprocket credentials (SHIPROCKET_EMAIL, SHIPROCKET_PASSWORD) are not configured on the backend.',
        code: 'SHIPROCKET_NOT_CONFIGURED',
      });
    }
    try {
      const sr = await createShiprocketShipment({
        orderId: order.id,
        orderDateIso: new Date(order.createdAt).toISOString(),
        buyerName: order.buyerName,
        shippingAddress: order.shippingAddress,
        itemName: order.listingTitle,
        subTotalInr: Math.round((order.amountCents + order.shippingCents) / 100),
      });
      const shipId = `shp_${uuidv4().slice(0, 10)}`;
      db.prepare(`
        INSERT INTO shipments (id, order_id, provider, carrier_name, shipment_id, tracking_number, label_url, status, created_at, updated_at)
        VALUES (?, ?, 'shiprocket', ?, ?, ?, ?, 'shipped', ?, ?)
      `).run(shipId, order.id, sr.carrierName, sr.shipmentId, sr.trackingNumber, sr.labelUrl, now, now);

      db.prepare("UPDATE orders SET status = 'shipped', tracking_number = ?, updated_at = ? WHERE id = ?").run(
        sr.trackingNumber,
        now,
        order.id,
      );
      pushNotification({
        userId: order.buyerId,
        type: 'shipping',
        title: 'Shipment Dispatched',
        body: `"${order.listingTitle}" shipped via ${sr.carrierName} (AWB: ${sr.trackingNumber}).`,
        link: '/orders',
      });
      const sRow = db.prepare('SELECT * FROM shipments WHERE id = ?').get(shipId) as Record<string, unknown>;
      return res.status(201).json(mapShipmentRow(sRow));
    } catch (err) {
      return res.status(502).json({ error: err instanceof Error ? err.message : 'Shiprocket shipment failed' });
    }
  }

  const carrierName = String(req.body?.carrierName ?? '').trim().slice(0, 60);
  const trackingNumber = String(req.body?.trackingNumber ?? '').trim().slice(0, 80);
  if (!carrierName || trackingNumber.length < 4) {
    return res.status(400).json({
      error: 'Enter an actual courier name and valid tracking number (min 4 chars). Fake tracking numbers are disabled.',
    });
  }

  const shipId = `shp_${uuidv4().slice(0, 10)}`;
  db.prepare(`
    INSERT INTO shipments (id, order_id, provider, carrier_name, shipment_id, tracking_number, label_url, status, created_at, updated_at)
    VALUES (?, ?, 'manual', ?, NULL, ?, NULL, 'shipped', ?, ?)
  `).run(shipId, order.id, carrierName, trackingNumber, now, now);

  db.prepare("UPDATE orders SET status = 'shipped', tracking_number = ?, updated_at = ? WHERE id = ?").run(
    trackingNumber,
    now,
    order.id,
  );
  pushNotification({
    userId: order.buyerId,
    type: 'shipping',
    title: 'Order Shipped',
    body: `"${order.listingTitle}" shipped via ${carrierName} (Tracking: ${trackingNumber}).`,
    link: '/orders',
  });
  const sRow = db.prepare('SELECT * FROM shipments WHERE id = ?').get(shipId) as Record<string, unknown>;
  res.status(201).json(mapShipmentRow(sRow));
});

ordersRouter.get('/:id/tracking', requireAuth, async (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!row) return res.status(404).json({ error: 'Order not found' });

  const order = mapOrderRow(row);
  if (order.buyerId !== req.user!.id && order.sellerId !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const shipmentRows = db
    .prepare('SELECT * FROM shipments WHERE order_id = ? ORDER BY created_at DESC')
    .all(order.id) as Array<Record<string, unknown>>;
  const shipments = shipmentRows.map(mapShipmentRow);

  let liveTracking: unknown = null;
  const srShip = shipments.find((s) => s.provider === 'shiprocket' && s.trackingNumber);
  if (srShip && isShiprocketConfigured()) {
    liveTracking = await fetchShiprocketTracking(srShip.trackingNumber).catch(() => null);
  }

  res.json({ order, shipments, liveTracking });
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
