import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db, mapUserRow, recordSuspiciousEvent } from '../db.js';
import {
  AuthedRequest,
  hashPassword,
  requireAuth,
  signAuthToken,
  verifyPassword,
} from '../middleware/auth.js';
import { UserRole } from '../types.js';

export const authRouter = Router();
const failedLoginTracker = new Map<string, { count: number; firstAt: number }>();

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
  const storeName = String(req.body?.storeName ?? user.storeName).trim().slice(0, 80);
  const storeLocation = String(req.body?.storeLocation ?? user.storeLocation).trim().slice(0, 80);
  const shippingPolicy =
    String(req.body?.shippingPolicy ?? user.shippingPolicy).trim().slice(0, 240) ||
    user.shippingPolicy;

  db.prepare(`
    UPDATE users
    SET display_name = ?, bio = ?, store_name = ?, store_location = ?, shipping_policy = ?
    WHERE id = ?
  `).run(displayName, bio, storeName, storeLocation, shippingPolicy, user.id);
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
      const now = Date.now();
      const entry = failedLoginTracker.get(identifier);
      const nextCount = entry && now - entry.firstAt < 600_000 ? entry.count + 1 : 1;
      failedLoginTracker.set(identifier, {
        count: nextCount,
        firstAt: entry && now - entry.firstAt < 600_000 ? entry.firstAt : now,
      });
      if (nextCount >= 5) {
        recordSuspiciousEvent({
          userId: user.id,
          username: user.username,
          eventType: 'failed_login_burst',
          severity: 'medium',
          details: `${nextCount} failed password attempts for "${identifier}".`,
        });
      }
      return res.status(401).json({ error: 'Invalid password.' });
    }
  }
  failedLoginTracker.delete(identifier);

  const token = signAuthToken(user);
  res.json({ user, token });
});

authRouter.post('/forgot-password', (req, res) => {
  const identifier = String(req.body?.identifier ?? req.body?.email ?? '').trim().toLowerCase();
  if (!identifier) {
    return res.status(400).json({ error: 'Please enter your email or username.' });
  }

  const row = db
    .prepare('SELECT id, email, username FROM users WHERE lower(email) = ? OR lower(username) = ?')
    .get(identifier, identifier) as { id: string; email: string; username: string } | undefined;

  if (!row) {
    return res.json({
      ok: true,
      message: 'If a matching SHOPON account exists, a 6-digit recovery code has been issued.',
    });
  }

  const code = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = Date.now() + 15 * 60 * 1000;
  db.prepare('UPDATE users SET reset_code = ?, reset_expires_at = ? WHERE id = ?').run(
    code,
    expiresAt,
    row.id,
  );

  res.json({
    ok: true,
    message: '6-digit verification code generated (expires in 15 minutes).',
    ...(!process.env.SMTP_HOST ? { sandboxResetCode: code } : {}),
  });
});

authRouter.post('/reset-password', (req, res) => {
  const identifier = String(req.body?.identifier ?? req.body?.email ?? '').trim().toLowerCase();
  const code = String(req.body?.code ?? '').trim();
  const newPassword = String(req.body?.newPassword ?? '');

  if (!identifier || !code) {
    return res.status(400).json({ error: 'Email/username and 6-digit recovery code are required.' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }

  const row = db
    .prepare('SELECT id, reset_code, reset_expires_at FROM users WHERE lower(email) = ? OR lower(username) = ?')
    .get(identifier, identifier) as
    | { id: string; reset_code: string | null; reset_expires_at: number | null }
    | undefined;

  if (!row || !row.reset_code || row.reset_code !== code) {
    return res.status(400).json({ error: 'Invalid verification code.' });
  }
  if (!row.reset_expires_at || row.reset_expires_at < Date.now()) {
    return res.status(400).json({ error: 'Verification code expired. Request a new one.' });
  }

  db.prepare(
    'UPDATE users SET password_hash = ?, reset_code = NULL, reset_expires_at = NULL WHERE id = ?',
  ).run(hashPassword(newPassword), row.id);

  res.json({ ok: true, message: 'Password updated! You can now sign in with your new password.' });
});

authRouter.post('/demo-login', (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ error: 'Demo login is disabled in production.' });
  }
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
