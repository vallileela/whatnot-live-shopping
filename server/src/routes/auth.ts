import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db, mapUserRow } from '../db.js';
import { UserRole } from '../types.js';

export const authRouter = Router();

authRouter.get('/users', (_req, res) => {
  const rows = db.prepare('SELECT * FROM users ORDER BY role DESC, username ASC').all();
  res.json(rows.map((r) => mapUserRow(r as Record<string, unknown>)));
});

authRouter.get('/users/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
  if (!row) return res.status(404).json({ error: 'User not found' });
  res.json(mapUserRow(row));
});

authRouter.post('/login', (req, res) => {
  const rawUsername = String(req.body?.username ?? '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
  const displayName = String(req.body?.displayName ?? rawUsername).trim() || rawUsername;
  const role: UserRole = req.body?.role === 'seller' ? 'seller' : 'buyer';

  if (!rawUsername || rawUsername.length < 2) {
    return res.status(400).json({ error: 'Username must be at least 2 characters (letters, numbers, underscores).' });
  }

  const existing = db.prepare('SELECT * FROM users WHERE username = ?').get(rawUsername) as Record<string, unknown> | undefined;
  if (existing) {
    return res.json(mapUserRow(existing));
  }

  const palette = ['#3b82f6', '#ec4899', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4'];
  const avatarColor = palette[Math.floor(Math.random() * palette.length)];
  const id = `user-${uuidv4().slice(0, 8)}`;

  db.prepare(`
    INSERT INTO users (id, username, display_name, avatar_color, balance_cents, role)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, rawUsername, displayName, avatarColor, 100000, role);

  const created = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(201).json(mapUserRow(created));
});

authRouter.post('/users/:id/topup', (req, res) => {
  const amountCents = Number(req.body?.amountCents ?? 50000);
  if (!Number.isInteger(amountCents) || amountCents <= 0 || amountCents > 1000000) {
    return res.status(400).json({ error: 'Invalid top-up amount.' });
  }
  const result = db.prepare('UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?').run(amountCents, req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'User not found' });

  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id) as Record<string, unknown>;
  res.json(mapUserRow(row));
});
