import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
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

seedIfEmpty();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    credentials: true,
  },
});

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

const roomContext = initRealtime(io);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, app: 'SHOPON', timestamp: Date.now() });
});

app.use('/api/auth', authRouter);
app.use('/api/shows', createShowsRouter(roomContext));
app.use('/api/orders', ordersRouter);
app.use('/api', productsRouter);
app.use('/api', createFeedRouter(roomContext));
app.use('/api', cartRouter);
app.use('/api/admin', createAdminRouter(roomContext));

// Serve built client when running single-service production deployment (e.g. Render)
const clientDist = path.resolve(process.cwd(), '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

const PORT = Number(process.env.PORT) || 4000;
server.listen(PORT, () => {
  console.log(`[shopon-server] listening on http://localhost:${PORT}`);
});
