import { Router } from 'express';
import { db, mapOrderRow } from '../db.js';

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
      .prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 50')
      .all() as Array<Record<string, unknown>>;
  }

  res.json(rows.map(mapOrderRow));
});

ordersRouter.post('/:id/ship', (req, res) => {
  const { sellerId } = req.body ?? {};
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
  if (!row) return res.status(404).json({ error: 'Order not found' });
  const order = mapOrderRow(row);
  if (order.sellerId !== sellerId) {
    return res.status(403).json({ error: 'Only the seller can mark this order shipped.' });
  }

  db.prepare("UPDATE orders SET status = 'shipped' WHERE id = ?").run(order.id);
  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>;
  res.json(mapOrderRow(updated));
});
