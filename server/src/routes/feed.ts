import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import {
  db,
  mapCommentRow,
  mapNotificationRow,
  mapProductRow,
  mapShowRow,
} from '../db.js';
import { AuthedRequest, getOptionalUser, requireAuth } from '../middleware/auth.js';
import { RoomContext } from '../realtime/socketHandlers.js';
import { pushNotification } from '../services/notifications.js';
import { FeedItem } from '../types.js';

export function createFeedRouter(ctx: RoomContext): Router {
  const router = Router();

  router.get('/feed', (req, res) => {
    const viewer = getOptionalUser(req);
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const onlyLive = req.query.live === 'true';

    const userAvatarMap = new Map<string, string>();
    for (const u of db.prepare('SELECT id, avatar_color FROM users').all() as Array<{ id: string; avatar_color: string }>) {
      userAvatarMap.set(u.id, u.avatar_color);
    }

    const likeCounts = new Map<string, number>();
    for (const row of db.prepare('SELECT target_id, COUNT(*) AS c FROM feed_likes GROUP BY target_id').all() as Array<{ target_id: string; c: number }>) {
      likeCounts.set(row.target_id, row.c);
    }

    const commentCounts = new Map<string, number>();
    for (const row of db.prepare('SELECT target_id, COUNT(*) AS c FROM feed_comments GROUP BY target_id').all() as Array<{ target_id: string; c: number }>) {
      commentCounts.set(row.target_id, row.c);
    }

    const myLikes = new Set<string>();
    const myWishlist = new Set<string>();
    const myFollows = new Set<string>();
    if (viewer) {
      for (const r of db.prepare('SELECT target_id FROM feed_likes WHERE user_id = ?').all(viewer.id) as Array<{ target_id: string }>) {
        myLikes.add(r.target_id);
      }
      for (const r of db.prepare('SELECT product_id FROM wishlist WHERE user_id = ?').all(viewer.id) as Array<{ product_id: string }>) {
        myWishlist.add(r.product_id);
      }
      for (const r of db.prepare('SELECT seller_id FROM follows WHERE follower_id = ?').all(viewer.id) as Array<{ seller_id: string }>) {
        myFollows.add(r.seller_id);
      }
    }

    const items: FeedItem[] = [];

    const shows = db
      .prepare("SELECT * FROM shows WHERE status != 'ended' ORDER BY CASE status WHEN 'live' THEN 0 ELSE 1 END, scheduled_at ASC")
      .all()
      .map((r) => mapShowRow(r as Record<string, unknown>, ctx.getViewerCount(String((r as Record<string, unknown>).id))));

    for (const show of shows) {
      const activeAuction = ctx.auctionEngine.getActiveAuction(show.id);
      const firstListing = db
        .prepare('SELECT * FROM listings WHERE show_id = ? ORDER BY sort_order ASC LIMIT 1')
        .get(show.id) as Record<string, unknown> | undefined;

      const priceCents = activeAuction
        ? activeAuction.currentBidCents
        : firstListing
        ? Number(firstListing.sale_type === 'bin' ? firstListing.price_cents : firstListing.starting_bid_cents)
        : 100;

      const linkedProductId = firstListing?.product_id ? String(firstListing.product_id) : undefined;
      const targetId = show.id;

      items.push({
        id: `feed-show-${show.id}`,
        kind: 'show',
        targetId,
        showId: show.id,
        productId: linkedProductId,
        sellerId: show.sellerId,
        sellerName: show.sellerName,
        sellerAvatarColor: userAvatarMap.get(show.sellerId) ?? '#ff245b',
        title: show.title,
        description: show.description,
        category: show.category,
        imageUrl: show.thumbnailUrl,
        videoUrl: show.videoUrl,
        priceCents,
        isLive: show.status === 'live',
        showStatus: show.status,
        viewerCount: show.viewerCount,
        likeCount: likeCounts.get(targetId) ?? 0,
        commentCount: commentCounts.get(targetId) ?? 0,
        likedByMe: myLikes.has(targetId),
        wishlistedByMe: linkedProductId ? myWishlist.has(linkedProductId) : false,
        followingSeller: myFollows.has(show.sellerId),
        activeAuction,
      });
    }

    if (!onlyLive) {
      const products = db
        .prepare("SELECT * FROM products WHERE is_active = 1 AND status != 'draft' AND stock > 0 ORDER BY created_at DESC")
        .all()
        .map((r) => mapProductRow(r as Record<string, unknown>));

      for (const p of products) {
        const targetId = p.id;
        items.push({
          id: `feed-prod-${p.id}`,
          kind: 'product',
          targetId,
          productId: p.id,
          sellerId: p.sellerId,
          sellerName: p.sellerName,
          sellerAvatarColor: userAvatarMap.get(p.sellerId) ?? '#ff245b',
          title: p.title,
          description: p.description,
          category: p.category,
          imageUrl: p.imageUrl,
          videoUrl: p.videoUrl,
          mediaUrls: p.mediaUrls,
          priceCents: p.priceCents,
          isLive: false,
          viewerCount: 0,
          likeCount: likeCounts.get(targetId) ?? 0,
          commentCount: commentCounts.get(targetId) ?? 0,
          likedByMe: myLikes.has(targetId),
          wishlistedByMe: myWishlist.has(p.id),
          followingSeller: myFollows.has(p.sellerId),
          activeAuction: null,
        });
      }
    }

    const filtered = items.filter((item) => {
      if (category === 'Videos') {
        if (!item.videoUrl || item.kind !== 'product') return false;
      } else if (category && category !== 'All' && category !== 'For You' && category !== 'Live Now') {
        if (item.category.toLowerCase() !== category.toLowerCase()) return false;
      }
      if (category === 'Live Now' && !item.isLive) return false;
      if (q) {
        const hay = `${item.title} ${item.description} ${item.sellerName} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    res.json(filtered);
  });

  router.post('/feed/:targetId/like', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const targetId = String(req.params.targetId);
    const existing = db.prepare('SELECT 1 FROM feed_likes WHERE user_id = ? AND target_id = ?').get(userId, targetId);

    let liked = false;
    if (existing) {
      db.prepare('DELETE FROM feed_likes WHERE user_id = ? AND target_id = ?').run(userId, targetId);
    } else {
      db.prepare('INSERT INTO feed_likes (user_id, target_id, created_at) VALUES (?, ?, ?)').run(userId, targetId, Date.now());
      liked = true;
    }

    const countRow = db.prepare('SELECT COUNT(*) AS count FROM feed_likes WHERE target_id = ?').get(targetId) as { count: number };
    ctx.io.to('feed:lobby').emit('feed:like', { targetId, likeCount: countRow.count });
    res.json({ liked, likeCount: countRow.count });
  });

  router.get('/feed/:targetId/comments', (req, res) => {
    const targetId = String(req.params.targetId);
    const rows = db
      .prepare('SELECT * FROM feed_comments WHERE target_id = ? ORDER BY created_at ASC LIMIT 100')
      .all(targetId);
    res.json(rows.map((r) => mapCommentRow(r as Record<string, unknown>)));
  });

  router.post('/feed/:targetId/comments', requireAuth, (req: AuthedRequest, res) => {
    const targetId = String(req.params.targetId);
    const text = String(req.body?.text ?? '').trim().slice(0, 300);
    if (!text) return res.status(400).json({ error: 'Comment cannot be empty.' });

    const id = uuidv4();
    const now = Date.now();
    db.prepare(`
      INSERT INTO feed_comments (id, target_id, user_id, username, text, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, targetId, req.user!.id, req.user!.username, text, now);

    const row = db.prepare('SELECT * FROM feed_comments WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json(mapCommentRow(row));
  });

  router.post('/sellers/:sellerId/follow', requireAuth, (req: AuthedRequest, res) => {
    const followerId = req.user!.id;
    const sellerId = String(req.params.sellerId);
    if (followerId === sellerId) {
      return res.status(400).json({ error: 'You cannot follow yourself.' });
    }

    const existing = db.prepare('SELECT 1 FROM follows WHERE follower_id = ? AND seller_id = ?').get(followerId, sellerId);
    let following = false;
    if (existing) {
      db.prepare('DELETE FROM follows WHERE follower_id = ? AND seller_id = ?').run(followerId, sellerId);
    } else {
      db.prepare('INSERT INTO follows (follower_id, seller_id, created_at) VALUES (?, ?, ?)').run(followerId, sellerId, Date.now());
      following = true;
      pushNotification({
        userId: sellerId,
        type: 'follow',
        title: 'New Follower!',
        body: `@${req.user!.username} started following your SHOPON store.`,
        link: `/sellers/${sellerId}`,
      });
    }

    const countRow = db.prepare('SELECT COUNT(*) AS count FROM follows WHERE seller_id = ?').get(sellerId) as { count: number };
    res.json({ following, followerCount: countRow.count });
  });

  router.get('/wishlist', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare(`
        SELECT p.* FROM wishlist w
        JOIN products p ON p.id = w.product_id
        WHERE w.user_id = ? AND p.is_active = 1
        ORDER BY w.created_at DESC
      `)
      .all(req.user!.id);
    res.json(rows.map((r) => mapProductRow(r as Record<string, unknown>)));
  });

  router.post('/wishlist/:productId', requireAuth, (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const productId = String(req.params.productId);
    const existing = db.prepare('SELECT 1 FROM wishlist WHERE user_id = ? AND product_id = ?').get(userId, productId);
    let wishlisted = false;
    if (existing) {
      db.prepare('DELETE FROM wishlist WHERE user_id = ? AND product_id = ?').run(userId, productId);
    } else {
      db.prepare('INSERT INTO wishlist (user_id, product_id, created_at) VALUES (?, ?, ?)').run(userId, productId, Date.now());
      wishlisted = true;
    }
    res.json({ wishlisted });
  });

  router.get('/notifications', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(req.user!.id);
    res.json(rows.map((r) => mapNotificationRow(r as Record<string, unknown>)));
  });

  router.post('/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
    res.json({ ok: true });
  });

  return router;
}
