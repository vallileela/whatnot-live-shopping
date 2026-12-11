import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db, mapBidRow, mapListingRow, mapProductRow, mapShowRow, mapUserRow } from '../db.js';
import { AuthedRequest, getOptionalUser, requireAuth, requireRole } from '../middleware/auth.js';
import { RoomContext } from '../realtime/socketHandlers.js';
import { videoProvider } from '../services/videoProvider.js';

export function createShowsRouter(ctx: RoomContext): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    let rows = db
      .prepare("SELECT * FROM shows ORDER BY CASE status WHEN 'live' THEN 0 WHEN 'upcoming' THEN 1 ELSE 2 END, scheduled_at ASC")
      .all() as Array<Record<string, unknown>>;

    if (category && category !== 'All' && category !== 'For You') {
      rows = rows.filter((r) => String(r.category).toLowerCase() === category.toLowerCase());
    }
    if (q) {
      rows = rows.filter(
        (r) =>
          String(r.title).toLowerCase().includes(q) ||
          String(r.seller_name).toLowerCase().includes(q) ||
          String(r.category).toLowerCase().includes(q),
      );
    }

    const shows = rows.map((r) => {
      const id = String(r.id);
      const activeAuction = ctx.auctionEngine.getActiveAuction(id);
      return {
        ...mapShowRow(r, ctx.getViewerCount(id)),
        activeAuction,
      };
    });

    res.json(shows);
  });

  router.get('/:id', (req, res) => {
    const row = db.prepare('SELECT * FROM shows WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
    if (!row) return res.status(404).json({ error: 'Show not found' });

    const show = mapShowRow(row, ctx.getViewerCount(req.params.id));
    const listings = db
      .prepare('SELECT * FROM listings WHERE show_id = ? ORDER BY sort_order ASC')
      .all(show.id)
      .map((r) => mapListingRow(r as Record<string, unknown>));

    const bids = db
      .prepare('SELECT * FROM bids WHERE show_id = ? ORDER BY created_at DESC LIMIT 30')
      .all(show.id)
      .map((r) => mapBidRow(r as Record<string, unknown>));

    res.json({
      ...show,
      listings,
      bids,
      activeAuction: ctx.auctionEngine.getActiveAuction(show.id),
    });
  });

  router.post('/', requireAuth, requireRole('seller', 'admin'), (req: AuthedRequest, res) => {
    const seller = req.user!;
    const { title, category, description, thumbnailUrl, videoUrl, goLiveNow } = req.body ?? {};
    if (!title || String(title).trim().length < 3) {
      return res.status(400).json({ error: 'Show title must be at least 3 characters.' });
    }

    const id = `show-${uuidv4().slice(0, 8)}`;
    const now = Date.now();
    const status = goLiveNow ? 'live' : 'upcoming';

    db.prepare(`
      INSERT INTO shows (id, seller_id, seller_name, title, category, description, status, thumbnail_url, video_url, scheduled_at, started_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      seller.id,
      seller.username,
      String(title).trim(),
      String(category || 'Collectibles'),
      String(description || ''),
      status,
      String(
        thumbnailUrl ||
          'https://images.unsplash.com/photo-1613771404784-3a5686aa2be3?auto=format&fit=crop&w=900&q=80',
      ),
      String(videoUrl || '/media/show-pokemon-breaks.mp4'),
      now,
      goLiveNow ? now : null,
    );

    const created = db.prepare('SELECT * FROM shows WHERE id = ?').get(id) as Record<string, unknown>;
    const mapped = mapShowRow(created, 0);
    ctx.io.to('feed:lobby').emit('feed:refresh');
    res.status(201).json(mapped);
  });

  router.post('/:id/status', requireAuth, (req: AuthedRequest, res) => {
    const showId = String(req.params.id);
    const { status } = req.body ?? {};
    const row = db.prepare('SELECT * FROM shows WHERE id = ?').get(showId) as Record<string, unknown> | undefined;
    if (!row) return res.status(404).json({ error: 'Show not found' });

    const show = mapShowRow(row);
    if (show.sellerId !== req.user!.id && req.user!.role !== 'admin') {
      return res.status(403).json({ error: 'Only the show host or admin can change show status.' });
    }
    if (status !== 'live' && status !== 'ended' && status !== 'upcoming') {
      return res.status(400).json({ error: 'Invalid status' });
    }

    if (status === 'ended') {
      ctx.auctionEngine.forceEnd(show.id);
    }

    db.prepare("UPDATE shows SET status = ?, started_at = CASE WHEN ? = 'live' AND started_at IS NULL THEN ? ELSE started_at END WHERE id = ?").run(
      status,
      status,
      Date.now(),
      show.id,
    );

    const updated = db.prepare('SELECT * FROM shows WHERE id = ?').get(show.id) as Record<string, unknown>;
    const mapped = mapShowRow(updated, ctx.getViewerCount(show.id));
    ctx.io.to(`show:${show.id}`).emit('show:status', mapped);
    ctx.io.to('feed:lobby').emit('feed:refresh');
    res.json(mapped);
  });

  router.post('/:id/listings', requireAuth, (req: AuthedRequest, res) => {
    const showId = String(req.params.id);
    const row = db.prepare('SELECT * FROM shows WHERE id = ?').get(showId) as Record<string, unknown> | undefined;
    if (!row) return res.status(404).json({ error: 'Show not found' });
    const show = mapShowRow(row);

    if (show.sellerId !== req.user!.id && req.user!.role !== 'admin') {
      return res.status(403).json({ error: 'Only the show host can add listings.' });
    }

    let {
      productId,
      title,
      description,
      imageUrl,
      saleType,
      startingBidCents,
      bidIncrementCents,
      priceCents,
      quantity,
      durationSeconds,
      suddenDeath,
    } = req.body ?? {};

    // Allow importing directly from seller's catalog Product
    if (productId) {
      const prodRow = db.prepare('SELECT * FROM products WHERE id = ? AND seller_id = ?').get(productId, show.sellerId) as
        | Record<string, unknown>
        | undefined;
      if (prodRow) {
        const prod = mapProductRow(prodRow);
        title = title || prod.title;
        description = description || prod.description;
        imageUrl = imageUrl || prod.imageUrl;
        priceCents = priceCents || prod.priceCents;
        quantity = quantity || Math.max(1, prod.stock);
      }
    }

    if (!title || String(title).trim().length < 2) {
      return res.status(400).json({ error: 'Listing title is required.' });
    }

    const countRow = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS maxOrder FROM listings WHERE show_id = ?').get(show.id) as { maxOrder: number };
    const id = `item-${uuidv4().slice(0, 8)}`;
    const resolvedSaleType = saleType === 'bin' ? 'bin' : 'auction';

    db.prepare(`
      INSERT INTO listings (
        id, show_id, product_id, title, description, image_url, sale_type,
        starting_bid_cents, bid_increment_cents, price_cents, quantity,
        duration_seconds, sudden_death, status, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?)
    `).run(
      id,
      show.id,
      productId ? String(productId) : null,
      String(title).trim(),
      String(description || ''),
      String(
        imageUrl ||
          'https://images.unsplash.com/photo-1613771404784-3a5686aa2be3?auto=format&fit=crop&w=600&q=80',
      ),
      resolvedSaleType,
      Math.max(100, Number(startingBidCents) || 100),
      Math.max(100, Number(bidIncrementCents) || 100),
      Math.max(100, Number(priceCents) || 1000),
      resolvedSaleType === 'bin' ? Math.max(1, Number(quantity) || 1) : 1,
      Math.min(120, Math.max(5, Number(durationSeconds) || 15)),
      suddenDeath ? 1 : 0,
      countRow.maxOrder + 1,
    );

    const listings = db
      .prepare('SELECT * FROM listings WHERE show_id = ? ORDER BY sort_order ASC')
      .all(show.id)
      .map((r) => mapListingRow(r as Record<string, unknown>));

    ctx.io.to(`show:${show.id}`).emit('listings:updated', listings);
    const created = listings.find((l) => l.id === id);
    res.status(201).json(created);
  });

  router.post('/:id/video-token', async (req, res) => {
    const row = db.prepare('SELECT * FROM shows WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
    if (!row) return res.status(404).json({ error: 'Show not found' });

    const show = mapShowRow(row);
    const caller = getOptionalUser(req);
    const requestedMode = req.body?.mode === 'publish' ? 'publish' : 'subscribe';

    const canPublish = Boolean(caller && (caller.id === show.sellerId || caller.role === 'admin'));
    if (requestedMode === 'publish' && !canPublish) {
      return res.status(403).json({
        error: 'Only the authenticated seller hosting this show can broadcast live video.',
      });
    }

    if (!videoProvider.isConfigured()) {
      return res.status(503).json({
        error:
          'Live video streaming is not configured on the server. Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET.',
        code: 'LIVEKIT_NOT_CONFIGURED',
      });
    }

    const role: 'host' | 'viewer' = requestedMode === 'publish' && canPublish ? 'host' : 'viewer';
    const identity = caller
      ? `${role}-${caller.id}`
      : `viewer-guest-${uuidv4().slice(0, 8)}`;
    const displayName = caller ? caller.displayName || caller.username : 'Guest Viewer';

    try {
      const token = await videoProvider.createSessionToken(show.id, identity, displayName, role);
      return res.json(token);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate LiveKit streaming token.',
      });
    }
  });

  // Backwards-compatible seller helper check
  void mapUserRow;

  return router;
}
