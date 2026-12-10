import express from 'express';
import cors from 'cors';
import http from 'node:http';
import { Server } from 'socket.io';
import { seedIfEmpty } from './db.js';
import { initRealtime } from './realtime/socketHandlers.js';
import { authRouter } from './routes/auth.js';
import { createShowsRouter } from './routes/shows.js';
import { ordersRouter } from './routes/orders.js';

seedIfEmpty();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: /^http:\/\/(localhost|127\.0\.0\.1):\d+$/,
    methods: ['GET', 'POST'],
  },
});

app.use(cors());
app.use(express.json());

const roomContext = initRealtime(io);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: Date.now() });
});

app.use('/api/auth', authRouter);
app.use('/api/shows', createShowsRouter(roomContext));
app.use('/api/orders', ordersRouter);

const PORT = Number(process.env.PORT) || 4000;
server.listen(PORT, () => {
  console.log(`[whatnot-mvp-server] listening on http://localhost:${PORT}`);
});
