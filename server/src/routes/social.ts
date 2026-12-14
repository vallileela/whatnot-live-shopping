import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db, mapDirectMessageRow, mapReportRow } from '../db.js';
import { AuthedRequest, requireAuth } from '../middleware/auth.js';
import { RoomContext } from '../realtime/socketHandlers.js';
import { pushNotification } from '../services/notifications.js';

export function createSocialRouter(ctx: RoomContext): Router {
  const router = Router();

  // Direct Buyer-Seller Messaging
  router.get('/messages', requireAuth, (req: AuthedRequest, res) => {
    const me = req.user!.id;
    const rows = db
      .prepare(`
        SELECT m.*,
               su.username AS sender_username, su.display_name AS sender_name,
               ru.username AS receiver_username,
               p.title AS product_title
        FROM direct_messages m
        LEFT JOIN users su ON su.id = m.sender_id
        LEFT JOIN users ru ON ru.id = m.receiver_id
        LEFT JOIN products p ON p.id = m.product_id
        WHERE m.sender_id = ? OR m.receiver_id = ?
        ORDER BY m.created_at ASC
        LIMIT 300
      `)
      .all(me, me) as Array<Record<string, unknown>>;

    const unreadRow = db
      .prepare('SELECT COUNT(*) AS c FROM direct_messages WHERE receiver_id = ? AND is_read = 0')
      .get(me) as { c: number };

    res.json({
      messages: rows.map(mapDirectMessageRow),
      unreadCount: unreadRow.c,
    });
  });

  router.post('/messages', requireAuth, (req: AuthedRequest, res) => {
    const sender = req.user!;
    const receiverId = String(req.body?.receiverId ?? '').trim();
    const productId = req.body?.productId ? String(req.body.productId).trim() : null;
    const text = String(req.body?.text ?? '').trim().slice(0, 600);

    if (!receiverId || receiverId === sender.id) {
      return res.status(400).json({ error: 'Valid recipient user is required.' });
    }
    if (!text) {
      return res.status(400).json({ error: 'Message text cannot be empty.' });
    }

    const receiver = db.prepare('SELECT id, username FROM users WHERE id = ?').get(receiverId) as
      | { id: string; username: string }
      | undefined;
    if (!receiver) {
      return res.status(404).json({ error: 'Recipient not found.' });
    }

    const id = uuidv4();
    const now = Date.now();
    db.prepare(`
      INSERT INTO direct_messages (id, sender_id, receiver_id, product_id, text, is_read, created_at)
      VALUES (?, ?, ?, ?, ?, 0, ?)
    `).run(id, sender.id, receiverId, productId, text, now);

    const row = db
      .prepare(`
        SELECT m.*,
               su.username AS sender_username, su.display_name AS sender_name,
               ru.username AS receiver_username,
               p.title AS product_title
        FROM direct_messages m
        LEFT JOIN users su ON su.id = m.sender_id
        LEFT JOIN users ru ON ru.id = m.receiver_id
        LEFT JOIN products p ON p.id = m.product_id
        WHERE m.id = ?
      `)
      .get(id) as Record<string, unknown>;

    const msg = mapDirectMessageRow(row);
    ctx.io.to(`user:${receiverId}`).emit('dm:new', msg);
    ctx.io.to(`user:${sender.id}`).emit('dm:new', msg);

    pushNotification({
      userId: receiverId,
      type: 'message',
      title: `Message from @${sender.username}`,
      body: text.slice(0, 90),
      link: '/notifications',
    });

    res.status(201).json(msg);
  });

  router.post('/messages/read', requireAuth, (req: AuthedRequest, res) => {
    const me = req.user!.id;
    const peerId = req.body?.peerId ? String(req.body.peerId) : '';
    if (peerId) {
      db.prepare('UPDATE direct_messages SET is_read = 1 WHERE receiver_id = ? AND sender_id = ?').run(me, peerId);
    } else {
      db.prepare('UPDATE direct_messages SET is_read = 1 WHERE receiver_id = ?').run(me);
    }
    res.json({ ok: true });
  });

  // Safety & Moderation Reports
  router.post('/reports', requireAuth, (req: AuthedRequest, res) => {
    const user = req.user!;
    const targetType = String(req.body?.targetType ?? 'product');
    const targetId = String(req.body?.targetId ?? '').trim();
    const reason = String(req.body?.reason ?? '').trim().slice(0, 400);

    if (!['product', 'seller', 'show', 'user'].includes(targetType)) {
      return res.status(400).json({ error: 'Invalid report target type.' });
    }
    if (!targetId || reason.length < 4) {
      return res.status(400).json({ error: 'Please provide a target ID and short reason (min 4 chars).' });
    }

    const id = `rep-${uuidv4().slice(0, 8)}`;
    db.prepare(`
      INSERT INTO reports (id, reporter_id, reporter_name, target_type, target_id, reason, status, admin_notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'open', '', ?)
    `).run(id, user.id, user.username, targetType, targetId, reason, Date.now());

    const row = db.prepare('SELECT * FROM reports WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json(mapReportRow(row));
  });

  return router;
}
