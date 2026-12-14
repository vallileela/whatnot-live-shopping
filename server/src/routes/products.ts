import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db, mapProductRow, mapQuestionRow, mapReviewRow, mapShowRow, mapUserRow } from '../db.js';
import { AuthedRequest, getOptionalUser, requireAuth, requireRole } from '../middleware/auth.js';
import { emitFeedRefresh, pushNotification } from '../services/notifications.js';

export const productsRouter = Router();

productsRouter.get('/products', (req, res) => {
  const viewer = getOptionalUser(req);
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const sellerId = typeof req.query.sellerId === 'string' ? req.query.sellerId.trim() : '';
  const includeDrafts =
    req.query.includeDrafts === 'true' &&
    Boolean(viewer && ((sellerId && viewer.id === sellerId) || viewer.role === 'admin'));
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  let rows = db
    .prepare(
      includeDrafts
        ? 'SELECT * FROM products WHERE is_active = 1 ORDER BY created_at DESC'
        : "SELECT * FROM products WHERE is_active = 1 AND status != 'draft' ORDER BY created_at DESC",
    )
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
  const colors = Array.isArray(req.body?.colors)
    ? req.body.colors.map((c: unknown) => String(c).trim()).filter(Boolean)
    : [];
  const sizes = Array.isArray(req.body?.sizes)
    ? req.body.sizes.map((s: unknown) => String(s).trim()).filter(Boolean)
    : [];
  const specs = Array.isArray(req.body?.specs)
    ? req.body.specs
        .map((sp: unknown) => {
          if (!sp || typeof sp !== 'object') return null;
          const r = sp as Record<string, unknown>;
          const label = String(r.label ?? '').trim();
          const value = String(r.value ?? '').trim();
          return label && value ? { label, value } : null;
        })
        .filter(Boolean)
    : [];
  const status = req.body?.status === 'draft' ? 'draft' : 'published';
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
    INSERT INTO products (
      id, seller_id, seller_name, title, description, category, image_url, video_url,
      media_urls, colors, sizes, specs, status, price_cents, stock, is_active, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).run(
    id,
    seller.id,
    seller.username,
    title,
    description,
    category,
    imageUrl,
    videoUrl,
    mediaUrlsJson,
    JSON.stringify(colors),
    JSON.stringify(sizes),
    JSON.stringify(specs),
    status,
    priceCents,
    stock,
    now,
  );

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
  const colors = Array.isArray(req.body?.colors)
    ? req.body.colors.map((c: unknown) => String(c).trim()).filter(Boolean)
    : existing.colors;
  const sizes = Array.isArray(req.body?.sizes)
    ? req.body.sizes.map((s: unknown) => String(s).trim()).filter(Boolean)
    : existing.sizes;
  const specs = Array.isArray(req.body?.specs)
    ? req.body.specs
        .map((sp: unknown) => {
          if (!sp || typeof sp !== 'object') return null;
          const r = sp as Record<string, unknown>;
          const label = String(r.label ?? '').trim();
          const value = String(r.value ?? '').trim();
          return label && value ? { label, value } : null;
        })
        .filter(Boolean)
    : existing.specs;
  const status =
    req.body?.status === 'draft' || req.body?.status === 'published'
      ? req.body.status
      : existing.status;
  const priceCents = req.body?.priceCents !== undefined ? Number(req.body.priceCents) : existing.priceCents;
  const stock = req.body?.stock !== undefined ? Number(req.body.stock) : existing.stock;
  const isActive = req.body?.isActive !== undefined ? (req.body.isActive ? 1 : 0) : (existing.isActive ? 1 : 0);

  db.prepare(`
    UPDATE products
    SET title = ?, description = ?, category = ?, image_url = ?, video_url = ?, media_urls = ?,
        colors = ?, sizes = ?, specs = ?, status = ?, price_cents = ?, stock = ?, is_active = ?
    WHERE id = ?
  `).run(
    title,
    description,
    category,
    imageUrl,
    videoUrl,
    JSON.stringify(mediaUrls),
    JSON.stringify(colors),
    JSON.stringify(sizes),
    JSON.stringify(specs),
    status,
    priceCents,
    stock,
    isActive,
    existing.id,
  );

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
    .prepare("SELECT * FROM products WHERE seller_id = ? AND is_active = 1 AND status != 'draft' ORDER BY created_at DESC")
    .all(seller.id)
    .map((r) => mapProductRow(r as Record<string, unknown>));

  const shows = db
    .prepare('SELECT * FROM shows WHERE seller_id = ? ORDER BY scheduled_at DESC')
    .all(seller.id)
    .map((r) => mapShowRow(r as Record<string, unknown>));

  const reviewRows = db
    .prepare('SELECT * FROM seller_reviews WHERE seller_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(seller.id) as Array<Record<string, unknown>>;
  const reviews = reviewRows.map(mapReviewRow);
  const reviewCount = reviews.length;
  const avgRating =
    reviewCount > 0
      ? Number((reviews.reduce((acc, r) => acc + r.rating, 0) / reviewCount).toFixed(1))
      : null;

  res.json({
    seller,
    followerCount: followerRow.count,
    following,
    avgRating,
    reviewCount,
    reviews,
    products,
    shows,
  });
});

// Seller Ratings & Reviews
productsRouter.get('/sellers/:id/reviews', (req, res) => {
  const rows = db
    .prepare('SELECT * FROM seller_reviews WHERE seller_id = ? ORDER BY created_at DESC LIMIT 100')
    .all(String(req.params.id)) as Array<Record<string, unknown>>;
  const reviews = rows.map(mapReviewRow);
  const reviewCount = reviews.length;
  const avgRating =
    reviewCount > 0
      ? Number((reviews.reduce((acc, r) => acc + r.rating, 0) / reviewCount).toFixed(1))
      : null;
  res.json({ reviews, reviewCount, avgRating });
});

productsRouter.post('/sellers/:id/reviews', requireAuth, (req: AuthedRequest, res) => {
  const buyer = req.user!;
  const sellerId = String(req.params.id);
  if (buyer.id === sellerId) {
    return res.status(400).json({ error: 'You cannot review your own store.' });
  }
  const sellerRow = db.prepare('SELECT id, username FROM users WHERE id = ?').get(sellerId) as
    | { id: string; username: string }
    | undefined;
  if (!sellerRow) return res.status(404).json({ error: 'Seller not found.' });

  const rating = Number(req.body?.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });
  }
  const comment = String(req.body?.comment ?? '').trim().slice(0, 400);
  const orderId = req.body?.orderId ? String(req.body.orderId).trim() : null;

  const existing = db
    .prepare('SELECT id FROM seller_reviews WHERE seller_id = ? AND buyer_id = ?')
    .get(sellerId, buyer.id) as { id: string } | undefined;

  const now = Date.now();
  const id = existing?.id || `rev-${uuidv4().slice(0, 8)}`;
  if (existing) {
    db.prepare(
      'UPDATE seller_reviews SET rating = ?, comment = ?, order_id = COALESCE(?, order_id), created_at = ? WHERE id = ?',
    ).run(rating, comment, orderId, now, id);
  } else {
    db.prepare(`
      INSERT INTO seller_reviews (id, seller_id, buyer_id, buyer_name, order_id, rating, comment, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, sellerId, buyer.id, buyer.username, orderId, rating, comment, now);
  }

  pushNotification({
    userId: sellerId,
    type: 'follow',
    title: `New ${rating}★ Store Review`,
    body: `@${buyer.username}: "${comment || `${rating}/5 stars`}"`,
    link: `/sellers/${sellerId}`,
  });

  const saved = db.prepare('SELECT * FROM seller_reviews WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(existing ? 200 : 201).json(mapReviewRow(saved));
});

// Product Q&A (Buyer questions & Seller answers)
productsRouter.get('/products/:id/questions', (req, res) => {
  const rows = db
    .prepare(`
      SELECT q.*, p.title AS product_title
      FROM product_questions q
      LEFT JOIN products p ON p.id = q.product_id
      WHERE q.product_id = ?
      ORDER BY q.created_at DESC
    `)
    .all(req.params.id) as Array<Record<string, unknown>>;
  res.json(rows.map(mapQuestionRow));
});

productsRouter.post('/products/:id/questions', requireAuth, (req: AuthedRequest, res) => {
  const buyer = req.user!;
  const prod = db.prepare('SELECT id, seller_id, title FROM products WHERE id = ?').get(String(req.params.id)) as
    | { id: string; seller_id: string; title: string }
    | undefined;
  if (!prod) return res.status(404).json({ error: 'Product not found' });

  const question = String(req.body?.question ?? '').trim().slice(0, 350);
  if (question.length < 3) {
    return res.status(400).json({ error: 'Question must be at least 3 characters.' });
  }

  const id = `q-${uuidv4().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO product_questions (id, product_id, seller_id, buyer_id, buyer_name, question, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, prod.id, prod.seller_id, buyer.id, buyer.username, question, Date.now());

  pushNotification({
    userId: prod.seller_id,
    type: 'message',
    title: `New question on ${prod.title}`,
    body: `@${buyer.username}: "${question.slice(0, 80)}"`,
    link: '/studio',
  });

  const row = db
    .prepare(`
      SELECT q.*, p.title AS product_title
      FROM product_questions q
      LEFT JOIN products p ON p.id = q.product_id
      WHERE q.id = ?
    `)
    .get(id) as Record<string, unknown>;
  res.status(201).json(mapQuestionRow(row));
});

productsRouter.get('/seller/questions', requireAuth, requireRole('seller', 'admin'), (req: AuthedRequest, res) => {
  const rows = db
    .prepare(`
      SELECT q.*, p.title AS product_title
      FROM product_questions q
      LEFT JOIN products p ON p.id = q.product_id
      WHERE q.seller_id = ?
      ORDER BY CASE WHEN q.answer IS NULL THEN 0 ELSE 1 END, q.created_at DESC
    `)
    .all(req.user!.id) as Array<Record<string, unknown>>;
  res.json(rows.map(mapQuestionRow));
});

productsRouter.patch('/questions/:id/answer', requireAuth, requireRole('seller', 'admin'), (req: AuthedRequest, res) => {
  const qId = String(req.params.id);
  const qRow = db
    .prepare(`
      SELECT q.*, p.title AS product_title
      FROM product_questions q
      LEFT JOIN products p ON p.id = q.product_id
      WHERE q.id = ?
    `)
    .get(qId) as Record<string, unknown> | undefined;
  if (!qRow) return res.status(404).json({ error: 'Question not found' });

  const q = mapQuestionRow(qRow);
  if (q.sellerId !== req.user!.id && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'You can only answer questions on your own products.' });
  }

  const answer = String(req.body?.answer ?? '').trim().slice(0, 500);
  if (!answer) return res.status(400).json({ error: 'Answer cannot be empty.' });

  db.prepare('UPDATE product_questions SET answer = ?, answered_at = ? WHERE id = ?').run(
    answer,
    Date.now(),
    q.id,
  );

  pushNotification({
    userId: q.buyerId,
    type: 'message',
    title: `Seller replied on ${q.productTitle || 'your question'}`,
    body: answer.slice(0, 90),
    link: `/products/${q.productId}`,
  });

  const updated = db
    .prepare(`
      SELECT q.*, p.title AS product_title
      FROM product_questions q
      LEFT JOIN products p ON p.id = q.product_id
      WHERE q.id = ?
    `)
    .get(q.id) as Record<string, unknown>;
  res.json(mapQuestionRow(updated));
});
