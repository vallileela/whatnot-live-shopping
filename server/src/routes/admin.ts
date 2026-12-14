import { Router } from 'express';
import {
  db,
  getPlatformSettings,
  mapBidRow,
  mapOrderRow,
  mapPaymentIntentRow,
  mapProductRow,
  mapReportRow,
  mapShipmentRow,
  mapShowRow,
  mapSuspiciousRow,
  mapUserRow,
  recordSuspiciousEvent,
} from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { RoomContext } from '../realtime/socketHandlers.js';

export function createAdminRouter(ctx: RoomContext): Router {
  const router = Router();
  router.use(requireAuth, requireRole('admin'));

  router.get('/stats', (_req, res) => {
    const usersCount = (db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number }).c;
    const sellersCount = (db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'seller'").get() as { c: number }).c;
    const verifiedSellersCount = (db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'seller' AND is_verified = 1").get() as { c: number }).c;
    const productsCount = (db.prepare('SELECT COUNT(*) AS c FROM products WHERE is_active = 1').get() as { c: number }).c;
    const liveShowsCount = (db.prepare("SELECT COUNT(*) AS c FROM shows WHERE status = 'live'").get() as { c: number }).c;
    const ordersCount = (db.prepare('SELECT COUNT(*) AS c FROM orders').get() as { c: number }).c;
    const gmvRow = db.prepare('SELECT COALESCE(SUM(amount_cents), 0) AS gmv, COALESCE(SUM(platform_fee_cents), 0) AS fees FROM orders').get() as {
      gmv: number;
      fees: number;
    };
    const activeAuctions = ctx.auctionEngine.listActiveAuctions();
    const openReportsCount = (db.prepare("SELECT COUNT(*) AS c FROM reports WHERE status = 'open'").get() as { c: number }).c;
    const suspiciousCount = (db.prepare('SELECT COUNT(*) AS c FROM suspicious_events').get() as { c: number }).c;
    const shipmentsCount = (db.prepare('SELECT COUNT(*) AS c FROM shipments').get() as { c: number }).c;

    res.json({
      usersCount,
      sellersCount,
      verifiedSellersCount,
      productsCount,
      liveShowsCount,
      ordersCount,
      gmvCents: gmvRow.gmv,
      platformFeesCents: gmvRow.fees,
      activeAuctionsCount: activeAuctions.length,
      openReportsCount,
      suspiciousCount,
      shipmentsCount,
    });
  });

  router.get('/users', (_req, res) => {
    const rows = db.prepare('SELECT * FROM users ORDER BY created_at DESC, username ASC').all();
    res.json(rows.map((r) => mapUserRow(r as Record<string, unknown>)));
  });

  router.patch('/users/:id', (req, res) => {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
    if (!row) return res.status(404).json({ error: 'User not found' });
    const target = mapUserRow(row);

    const role = req.body?.role && ['buyer', 'seller', 'admin'].includes(req.body.role) ? req.body.role : target.role;
    const isBanned = req.body?.isBanned !== undefined ? (req.body.isBanned ? 1 : 0) : (target.isBanned ? 1 : 0);
    const isVerified = req.body?.isVerified !== undefined ? (req.body.isVerified ? 1 : 0) : (target.isVerified ? 1 : 0);

    db.prepare('UPDATE users SET role = ?, is_banned = ?, is_verified = ? WHERE id = ?').run(
      role,
      isBanned,
      isVerified,
      target.id,
    );
    if (isBanned && !target.isBanned) {
      recordSuspiciousEvent({
        userId: target.id,
        username: target.username,
        eventType: 'account_suspended',
        severity: 'high',
        details: `Admin suspended @${target.username}.`,
      });
    }
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(target.id) as Record<string, unknown>;
    res.json(mapUserRow(updated));
  });

  router.get('/products', (_req, res) => {
    const rows = db.prepare('SELECT * FROM products ORDER BY created_at DESC').all();
    res.json(rows.map((r) => mapProductRow(r as Record<string, unknown>)));
  });

  router.delete('/products/:id', (req, res) => {
    db.prepare('UPDATE products SET is_active = 0 WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  router.get('/shows', (_req, res) => {
    const rows = db.prepare('SELECT * FROM shows ORDER BY scheduled_at DESC').all() as Array<Record<string, unknown>>;
    res.json(rows.map((r) => mapShowRow(r, ctx.getViewerCount(String(r.id)))));
  });

  router.post('/shows/:id/end', (req, res) => {
    ctx.auctionEngine.forceEnd(req.params.id);
    db.prepare("UPDATE shows SET status = 'ended' WHERE id = ?").run(req.params.id);
    const row = db.prepare('SELECT * FROM shows WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
    if (!row) return res.status(404).json({ error: 'Show not found' });
    const show = mapShowRow(row, ctx.getViewerCount(req.params.id));
    ctx.io.to(`show:${show.id}`).emit('show:status', show);
    res.json(show);
  });

  router.get('/orders', (_req, res) => {
    const rows = db.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 100').all();
    res.json(rows.map((r) => mapOrderRow(r as Record<string, unknown>)));
  });

  router.get('/auctions', (_req, res) => {
    const active = ctx.auctionEngine.listActiveAuctions();
    const recentBids = db
      .prepare('SELECT * FROM bids ORDER BY created_at DESC LIMIT 50')
      .all()
      .map((r) => mapBidRow(r as Record<string, unknown>));
    res.json({ active, recentBids });
  });

  router.get('/reports', (_req, res) => {
    const rows = db.prepare('SELECT * FROM reports ORDER BY created_at DESC LIMIT 100').all();
    res.json(rows.map((r) => mapReportRow(r as Record<string, unknown>)));
  });

  router.patch('/reports/:id', (req, res) => {
    const status = String(req.body?.status ?? '');
    if (!['open', 'resolved', 'dismissed'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status (open, resolved, dismissed).' });
    }
    const adminNotes = String(req.body?.adminNotes ?? '').trim().slice(0, 300);
    const result = db.prepare('UPDATE reports SET status = ?, admin_notes = ? WHERE id = ?').run(
      status,
      adminNotes,
      req.params.id,
    );
    if (result.changes === 0) return res.status(404).json({ error: 'Report not found' });
    const row = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id) as Record<string, unknown>;
    res.json(mapReportRow(row));
  });

  router.get('/suspicious', (_req, res) => {
    const rows = db.prepare('SELECT * FROM suspicious_events ORDER BY created_at DESC LIMIT 100').all();
    res.json(rows.map((r) => mapSuspiciousRow(r as Record<string, unknown>)));
  });

  router.get('/payments', (_req, res) => {
    const rows = db.prepare('SELECT * FROM payment_intents ORDER BY created_at DESC LIMIT 100').all();
    res.json(rows.map((r) => mapPaymentIntentRow(r as Record<string, unknown>)));
  });

  router.get('/shipments', (_req, res) => {
    const rows = db.prepare('SELECT * FROM shipments ORDER BY created_at DESC LIMIT 100').all();
    res.json(rows.map((r) => mapShipmentRow(r as Record<string, unknown>)));
  });

  router.get('/settings', (_req, res) => {
    res.json(getPlatformSettings());
  });

  router.patch('/settings', (req, res) => {
    if (req.body?.platformFeeRate !== undefined) {
      const rate = Number(req.body.platformFeeRate);
      if (!Number.isFinite(rate) || rate < 0 || rate > 0.35) {
        return res.status(400).json({ error: 'Platform fee rate must be between 0 and 0.35.' });
      }
      db.prepare("INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('platform_fee_rate', ?)").run(String(rate));
    }
    if (req.body?.flatShippingCents !== undefined) {
      const ship = Number(req.body.flatShippingCents);
      if (!Number.isInteger(ship) || ship < 0 || ship > 50000) {
        return res.status(400).json({ error: 'Flat shipping cents must be 0..50000.' });
      }
      db.prepare("INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('flat_shipping_cents', ?)").run(String(ship));
    }
    if (req.body?.announcement !== undefined) {
      db.prepare("INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('announcement', ?)").run(
        String(req.body.announcement).trim().slice(0, 200),
      );
    }
    if (req.body?.maintenanceMode !== undefined) {
      db.prepare("INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('maintenance_mode', ?)").run(
        req.body.maintenanceMode ? '1' : '0',
      );
    }
    res.json(getPlatformSettings());
  });

  return router;
}
