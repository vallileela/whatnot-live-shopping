import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { seedIfEmpty } from './db.js';
import { initRealtime } from './realtime/socketHandlers.js';
import { authRouter } from './routes/auth.js';
import { createShowsRouter } from './routes/shows.js';
import { ordersRouter } from './routes/orders.js';
import { productsRouter } from './routes/products.js';
import { createFeedRouter } from './routes/feed.js';
import { cartRouter } from './routes/cart.js';
import { createAdminRouter } from './routes/admin.js';
import { createSocialRouter } from './routes/social.js';
import { UPLOADS_DIR, uploadsRouter } from './routes/uploads.js';
import { createRateLimiter, securityHeaders } from './middleware/rateLimit.js';
import { db } from './db.js';

const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Load optional .env files cleanly without overriding explicit host environment variables
for (const envPath of [path.join(SERVER_ROOT, '.env'), path.join(SERVER_ROOT, '..', '.env')]) {
  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (!(key in process.env)) {
        process.env[key] = val;
      }
    }
  }
}

seedIfEmpty();

const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const isAllowedOrigin = (origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void) => {
  if (!origin) return cb(null, true);
  if (
    origin.startsWith('http://localhost') ||
    origin.startsWith('http://127.0.0.1') ||
    origin.startsWith('https://localhost') ||
    origin.startsWith('capacitor://') ||
    origin.endsWith('.onrender.com') ||
    allowedOrigins.includes(origin)
  ) {
    return cb(null, true);
  }
  return cb(null, allowedOrigins.length === 0);
};

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: isAllowedOrigin,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    credentials: true,
  },
});

const MEDIA_DIR = path.resolve(SERVER_ROOT, 'assets', 'videos');
fs.mkdirSync(MEDIA_DIR, { recursive: true });

app.use(securityHeaders);
app.use(cors({ origin: isAllowedOrigin, credentials: true }));
app.use(express.json({ limit: '2mb' }));

const authLimiter = createRateLimiter({ windowMs: 60_000, max: 40, label: 'auth' });
const uploadLimiter = createRateLimiter({ windowMs: 60_000, max: 30, label: 'uploads' });
app.use(
  '/uploads',
  express.static(UPLOADS_DIR, {
    acceptRanges: true,
    maxAge: '7d',
  }),
);
app.use(
  '/media',
  express.static(MEDIA_DIR, {
    acceptRanges: true,
    maxAge: '7d',
  }),
);

const roomContext = initRealtime(io);

app.get('/api/health', (_req, res) => {
  const row = db.prepare('SELECT 1 AS ok').get() as { ok: number } | undefined;
  res.json({ ok: Boolean(row?.ok), app: 'SHOPON', timestamp: Date.now() });
});

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);
app.use('/api/auth', authRouter);
app.use('/api/shows', createShowsRouter(roomContext));
app.use('/api/orders', ordersRouter);
app.use('/api', productsRouter);
app.use('/api', createFeedRouter(roomContext));
app.use('/api', createSocialRouter(roomContext));
app.use('/api', cartRouter);
app.use('/api/uploads', uploadLimiter);
app.use('/api', uploadsRouter);
app.use('/api/admin', createAdminRouter(roomContext));

// Serve built client when running single-service production deployment (e.g. Render)
const clientDist = path.resolve(SERVER_ROOT, '..', 'client', 'dist');
const serverPublic = path.resolve(SERVER_ROOT, 'public');
const staticUiDir = fs.existsSync(clientDist)
  ? clientDist
  : fs.existsSync(serverPublic)
  ? serverPublic
  : null;
if (staticUiDir) {
  app.use(express.static(staticUiDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io') || req.path.startsWith('/uploads') || req.path.startsWith('/media')) return next();
    res.sendFile(path.join(staticUiDir, 'index.html'));
  });
}

const PORT = Number(process.env.PORT) || 4000;
server.listen(PORT, () => {
  console.log(`[shopon-server] listening on http://localhost:${PORT}`);
});
