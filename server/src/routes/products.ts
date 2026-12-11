import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db, mapProductRow, mapShowRow, mapUserRow } from '../db.js';
import { AuthedRequest, getOptionalUser, requireAuth, requireRole } from '../middleware/auth.js';
import { emitFeedRefresh } from '../services/notifications.js';

export const productsRouter = Router();

productsRouter.get('/products', (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const sellerId = typeof req.query.sellerId === 'string' ? req.query.sellerId.trim() : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  let rows = db
    .prepare('SELECT * FROM products WHERE is_active = 1 ORDER BY created_at DESC')
    .all() as Array<Record<string, unknown>>;

  if (sellerId) {
    rows = rows.filter((r) => String(r.seller_id) === sellerId);
  }
  if (category && category !== 'All' && category !== 'For You') {
    rows = rows.filter((r) => String(r.category).toLowerCase() === category.toLowerCase());
  }
  if (q) {
    rows = rows.filter(
      (r) =>
        String(r.title).toLowerCase().includes(q) ||
        String(r.description).toLowerCase().includes(q) ||
        String(r.seller_name).toLowerCase().includes(q),
    );
  }

  res.json(rows.map(mapProductRow));
});

productsRouter.get('/products/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
  if (!row) return res.status(404).json({ error: 'Product not found' });

  const product = mapProductRow(row);
  const user = getOptionalUser(req);
  const wishlisted = user
    ? Boolean(db.prepare('SELECT 1 FROM wishlist WHERE user_id = ? AND product_id = ?').get(user.id, product.id))
    : false;

  res.json({ ...product, wishlisted });
});

productsRouter.post('/products', requireAuth, requireRole('seller', 'admin'), (req: AuthedRequest, res) => {
  const seller = req.user!;
  const title = String(req.body?.title ?? '').trim();
  const description = String(req.body?.description ?? '').trim();
  const category = String(req.body?.category ?? 'Collectibles').trim() || 'Collectibles';
  const imageUrl = String(req.body?.imageUrl ?? '').trim() ||
    'https://images.unsplash.com/photo-1613771404784-3a5686aa2be3?auto=format&fit=crop&w=800&q=80';
  const videoUrl = String(req.body?.videoUrl ?? '').trim();
  const rawMedia = Array.isArray(req.body?.mediaUrls) ? req.body.mediaUrls.map(String).filter(Boolean) : [];
  const mediaUrlsJson = JSON.stringify(rawMedia);
  const priceCents = Number(req.body?.priceCents);
  const stock = Number(req.body?.stock ?? 1);

  if (title.length < 2) {
    return res.status(400).json({ error: 'Product title must be at least 2 characters.' });
  }
  if (!Number.isInteger(priceCents) || priceCents < 100) {
    return res.status(400).json({ error: 'Price must be at least $1.00 (100 cents).' });
  }
  if (!Number.isInteger(stock) || stock < 0) {
    return res.status(400).json({ error: 'Stock must be a non-negative integer.' });
  }

  const id = `prod-${uuidv4().slice(0, 8)}`;
  const now = Date.now();
  db.prepare(`
    INSERT INTO products (id, seller_id, seller_name, title, description, category, image_url, video_url, media_urls, price_cents, stock, is_active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).run(id, seller.id, seller.username, title, description, category, imageUrl, videoUrl, mediaUrlsJson, priceCents, stock, now);

  const created = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Record<string, unknown>;
  emitFeedRefresh();
  res.status(201).json(mapProductRow(created));
});

productsRouter.patch('/products/:id', requireAuth, requireRole('seller', 'admin'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const existingRow = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existingRow) return res.status(404).json({ error: 'Product not found' });

  const existing = mapProductRow(existingRow);
  if (existing.sellerId !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'You can only edit your own products.' });
  }

  const title = req.body?.title !== undefined ? String(req.body.title).trim() : existing.title;
  const description = req.body?.description !== undefined ? String(req.body.description).trim() : existing.description;
  const category = req.body?.category !== undefined ? String(req.body.category).trim() : existing.category;
  const imageUrl = req.body?.imageUrl !== undefined ? String(req.body.imageUrl).trim() : existing.imageUrl;
  const videoUrl = req.body?.videoUrl !== undefined ? String(req.body.videoUrl).trim() : existing.videoUrl;
  const mediaUrls = Array.isArray(req.body?.mediaUrls)
    ? req.body.mediaUrls.map(String).filter(Boolean)
    : existing.mediaUrls;
  const priceCents = req.body?.priceCents !== undefined ? Number(req.body.priceCents) : existing.priceCents;
  const stock = req.body?.stock !== undefined ? Number(req.body.stock) : existing.stock;
  const isActive = req.body?.isActive !== undefined ? (req.body.isActive ? 1 : 0) : (existing.isActive ? 1 : 0);

  db.prepare(`
    UPDATE products
    SET title = ?, description = ?, category = ?, image_url = ?, video_url = ?, media_urls = ?, price_cents = ?, stock = ?, is_active = ?
    WHERE id = ?
  `).run(title, description, category, imageUrl, videoUrl, JSON.stringify(mediaUrls), priceCents, stock, isActive, existing.id);

  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(existing.id) as Record<string, unknown>;
  emitFeedRefresh();
  res.json(mapProductRow(updated));
});

productsRouter.delete('/products/:id', requireAuth, requireRole('seller', 'admin'), (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const existingRow = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existingRow) return res.status(404).json({ error: 'Product not found' });
  const existing = mapProductRow(existingRow);

  if (existing.sellerId !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'You can only delete your own products.' });
  }

  db.prepare('UPDATE products SET is_active = 0 WHERE id = ?').run(existing.id);
  emitFeedRefresh();
  res.json({ ok: true });
});

productsRouter.get('/sellers/:id', (req, res) => {
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
  if (!userRow) return res.status(404).json({ error: 'Seller not found' });

  const seller = mapUserRow(userRow);
  const viewer = getOptionalUser(req);

  const followerRow = db.prepare('SELECT COUNT(*) AS count FROM follows WHERE seller_id = ?').get(seller.id) as { count: number };
  const following = viewer
    ? Boolean(db.prepare('SELECT 1 FROM follows WHERE follower_id = ? AND seller_id = ?').get(viewer.id, seller.id))
    : false;

  const products = db
    .prepare('SELECT * FROM products WHERE seller_id = ? AND is_active = 1 ORDER BY created_at DESC')
    .all(seller.id)
    .map((r) => mapProductRow(r as Record<string, unknown>));

  const shows = db
    .prepare('SELECT * FROM shows WHERE seller_id = ? ORDER BY scheduled_at DESC')
    .all(seller.id)
    .map((r) => mapShowRow(r as Record<string, unknown>));

  res.json({
    seller,
    followerCount: followerRow.count,
    following,
    products,
    shows,
  });
});
