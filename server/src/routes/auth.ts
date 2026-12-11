import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db, mapUserRow } from '../db.js';
import {
  AuthedRequest,
  hashPassword,
  requireAuth,
  signAuthToken,
  verifyPassword,
} from '../middleware/auth.js';
import { UserRole } from '../types.js';

export const authRouter = Router();

authRouter.get('/users', (_req, res) => {
  const rows = db
    .prepare('SELECT id, username, email, display_name, avatar_color, bio, balance_cents, role, is_banned, created_at FROM users ORDER BY role DESC, username ASC')
    .all();
  res.json(rows.map((r) => mapUserRow(r as Record<string, unknown>)));
});

authRouter.get('/users/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
  if (!row) return res.status(404).json({ error: 'User not found' });
  res.json(mapUserRow(row));
});

authRouter.get('/me', requireAuth, (req: AuthedRequest, res) => {
  res.json(req.user);
});

authRouter.patch('/me', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const displayName = String(req.body?.displayName ?? user.displayName).trim() || user.displayName;
  const bio = String(req.body?.bio ?? user.bio).trim().slice(0, 300);

  db.prepare('UPDATE users SET display_name = ?, bio = ? WHERE id = ?').run(displayName, bio, user.id);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as Record<string, unknown>;
  res.json(mapUserRow(updated));
});

authRouter.post('/register', (req, res) => {
  const rawUsername = String(req.body?.username ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '');
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  const displayName = String(req.body?.displayName ?? rawUsername).trim() || rawUsername;
  const role: UserRole = req.body?.role === 'seller' ? 'seller' : 'buyer';

  if (rawUsername.length < 3) {
    return res.status(400).json({ error: 'Username must be at least 3 characters (letters, numbers, _).' });
  }
  if (!email.includes('@')) {
    return res.status(400).json({ error: 'A valid email address is required.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  const dup = db
    .prepare('SELECT id FROM users WHERE username = ? OR email = ?')
    .get(rawUsername, email);
  if (dup) {
    return res.status(409).json({ error: 'Username or email is already registered.' });
  }

  const palette = ['#ff245b', '#8b5cf6', '#3b82f6', '#10b981', '#f59e0b', '#06b6d4'];
  const avatarColor = palette[Math.floor(Math.random() * palette.length)];
  const id = `user-${uuidv4().slice(0, 8)}`;
  const passwordHash = hashPassword(password);

  db.prepare(`
    INSERT INTO users (id, username, email, password_hash, display_name, avatar_color, bio, balance_cents, role, is_banned, created_at)
    VALUES (?, ?, ?, ?, ?, ?, '', 100000, ?, 0, ?)
  `).run(id, rawUsername, email, passwordHash, displayName, avatarColor, role, Date.now());

  const created = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown>;
  const user = mapUserRow(created);
  const token = signAuthToken(user);
  res.status(201).json({ user, token });
});

authRouter.post('/login', (req, res) => {
  const identifier = String(req.body?.identifier ?? req.body?.email ?? req.body?.username ?? '')
    .trim()
    .toLowerCase();
  const password = String(req.body?.password ?? '');

  if (!identifier) {
    return res.status(400).json({ error: 'Email or username is required.' });
  }

  const row = db
    .prepare('SELECT * FROM users WHERE lower(email) = ? OR lower(username) = ?')
    .get(identifier, identifier) as Record<string, unknown> | undefined;

  if (!row) {
    return res.status(401).json({ error: 'Invalid credentials.' });
  }

  const user = mapUserRow(row);
  if (user.isBanned) {
    return res.status(403).json({ error: 'This account has been suspended.' });
  }

  const storedHash = row.password_hash ? String(row.password_hash) : '';
  if (storedHash) {
    if (!password || !verifyPassword(password, storedHash)) {
      return res.status(401).json({ error: 'Invalid password.' });
    }
  }

  const token = signAuthToken(user);
  res.json({ user, token });
});

authRouter.post('/demo-login', (req, res) => {
  const userId = String(req.body?.userId ?? '');
  if (!userId) return res.status(400).json({ error: 'userId is required.' });

  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown> | undefined;
  if (!row) return res.status(404).json({ error: 'Demo user not found.' });

  const user = mapUserRow(row);
  if (user.isBanned) return res.status(403).json({ error: 'Account suspended.' });

  const token = signAuthToken(user);
  res.json({ user, token });
});

authRouter.post('/users/:id/topup', requireAuth, (req: AuthedRequest, res) => {
  const userId = String(req.params.id);
  if (req.user!.id !== userId && req.user!.role !== 'admin') {
    return res.status(403).json({ error: 'Cannot top up another user wallet.' });
  }
  const amountCents = Number(req.body?.amountCents ?? 50000);
  if (!Number.isInteger(amountCents) || amountCents <= 0 || amountCents > 1000000) {
    return res.status(400).json({ error: 'Invalid top-up amount.' });
  }
  const result = db.prepare('UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?').run(amountCents, userId);
  if (result.changes === 0) return res.status(404).json({ error: 'User not found' });

  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
  res.json(mapUserRow(row));
});
