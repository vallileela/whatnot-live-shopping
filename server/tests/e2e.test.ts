import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import { Server } from 'socket.io';
import { io as ioClient } from '../../client/node_modules/socket.io-client/build/esm/index.js';
import { seedIfEmpty } from '../src/db.ts';
import { initRealtime } from '../src/realtime/socketHandlers.ts';
import { authRouter } from '../src/routes/auth.ts';
import { createShowsRouter } from '../src/routes/shows.ts';
import { ordersRouter } from '../src/routes/orders.ts';
import { productsRouter } from '../src/routes/products.ts';
import { createFeedRouter } from '../src/routes/feed.ts';
import { cartRouter } from '../src/routes/cart.ts';
import { createAdminRouter } from '../src/routes/admin.ts';

seedIfEmpty();

test('SHOPON end-to-end buyer, seller, checkout, live auction, and admin workflow', async () => {
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: true } });
  const ctx = initRealtime(io);

  app.use(express.json());
  app.use('/api/auth', authRouter);
  app.use('/api/shows', createShowsRouter(ctx));
  app.use('/api/orders', ordersRouter);
  app.use('/api', productsRouter);
  app.use('/api', createFeedRouter(ctx));
  app.use('/api', cartRouter);
  app.use('/api/admin', createAdminRouter(ctx));

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const apiCall = async <T>(path: string, opts?: RequestInit & { token?: string }): Promise<{ status: number; data: T }> => {
    const res = await fetch(`${baseUrl}${path}`, {
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        ...(opts?.token ? { Authorization: `Bearer ${opts.token}` } : {}),
        ...(opts?.headers || {}),
      },
    });
    const data = (await res.json().catch(() => ({}))) as T;
    return { status: res.status, data };
  };

  try {
    // 1. Register Seller + Buyer, and demo-login Admin
    const suffix = Date.now().toString().slice(-6);
    const sellerReg = await apiCall<{ user: { id: string; role: string }; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        username: `e2eseller_${suffix}`,
        email: `e2eseller_${suffix}@shopon.live`,
        password: 'password123',
        displayName: 'E2E Seller',
        role: 'seller',
      }),
    });
    assert.equal(sellerReg.status, 201);
    const sellerToken = sellerReg.data.token;

    const buyerReg = await apiCall<{ user: { id: string; role: string }; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        username: `e2ebuyer_${suffix}`,
        email: `e2ebuyer_${suffix}@shopon.live`,
        password: 'password123',
        displayName: 'E2E Buyer',
        role: 'buyer',
      }),
    });
    assert.equal(buyerReg.status, 201);
    const buyerToken = buyerReg.data.token;

    // 2. RBAC guard: buyer cannot access /api/admin/stats
    const forbiddenAdmin = await apiCall('/api/admin/stats', { token: buyerToken });
    assert.equal(forbiddenAdmin.status, 403);

    // 3. Seller creates a product
    const prodRes = await apiCall<{ id: string; stock: number }>('/api/products', {
      method: 'POST',
      token: sellerToken,
      body: JSON.stringify({
        title: `E2E Grail Card ${suffix}`,
        description: 'Mint slab',
        category: 'Trading Cards',
        priceCents: 2500,
        stock: 3,
      }),
    });
    assert.equal(prodRes.status, 201);
    const productId = prodRes.data.id;

    // 4. Vertical Feed includes the new product, and Buyer can like + comment + follow
    const feedRes = await apiCall<Array<{ targetId: string }>>('/api/feed', { token: buyerToken });
    assert.equal(feedRes.status, 200);
    assert.ok(feedRes.data.some((f) => f.targetId === productId));

    const likeRes = await apiCall<{ liked: boolean; likeCount: number }>(`/api/feed/${productId}/like`, {
      method: 'POST',
      token: buyerToken,
    });
    assert.equal(likeRes.data.liked, true);

    const commentRes = await apiCall<{ id: string }>(`/api/feed/${productId}/comments`, {
      method: 'POST',
      token: buyerToken,
      body: JSON.stringify({ text: 'Fire card!' }),
    });
    assert.equal(commentRes.status, 201);

    // 5. Cart + Safe Test-Mode Checkout (Decline guard -> Confirmed Payment)
    const addCartRes = await apiCall<Array<{ productId: string }>>('/api/cart', {
      method: 'POST',
      token: buyerToken,
      body: JSON.stringify({ productId, quantity: 2 }),
    });
    assert.equal(addCartRes.status, 201);

    const intentFail = await apiCall<{ paymentIntent: { id: string } }>('/api/checkout/intent', {
      method: 'POST',
      token: buyerToken,
      body: JSON.stringify({ methodLabel: 'Test Card' }),
    });
    assert.equal(intentFail.status, 201);

    const declinedRes = await apiCall('/api/checkout/confirm', {
      method: 'POST',
      token: buyerToken,
      body: JSON.stringify({ paymentIntentId: intentFail.data.paymentIntent.id, simulateFailure: true }),
    });
    assert.equal(declinedRes.status, 402);

    // Stock must remain untouched (3) after declined payment
    const prodAfterFail = await apiCall<{ stock: number }>(`/api/products/${productId}`);
    assert.equal(prodAfterFail.data.stock, 3);

    // Now confirm real checkout
    const intentOk = await apiCall<{ paymentIntent: { id: string } }>('/api/checkout/intent', {
      method: 'POST',
      token: buyerToken,
      body: JSON.stringify({ methodLabel: 'Test Card' }),
    });
    const confirmOk = await apiCall<{ confirmed: boolean; orders: Array<{ id: string; status: string }> }>(
      '/api/checkout/confirm',
      {
        method: 'POST',
        token: buyerToken,
        body: JSON.stringify({ paymentIntentId: intentOk.data.paymentIntent.id, simulateFailure: false }),
      },
    );
    assert.equal(confirmOk.status, 200);
    assert.equal(confirmOk.data.confirmed, true);
    assert.equal(confirmOk.data.orders[0].status, 'paid');

    const prodAfterConfirm = await apiCall<{ stock: number }>(`/api/products/${productId}`);
    assert.equal(prodAfterConfirm.data.stock, 1);

    // Seller updates shipping status -> shipped
    const shipRes = await apiCall<{ status: string; trackingNumber: string }>(
      `/api/orders/${confirmOk.data.orders[0].id}/status`,
      {
        method: 'PATCH',
        token: sellerToken,
        body: JSON.stringify({ status: 'shipped' }),
      },
    );
    assert.equal(shipRes.status, 200);
    assert.equal(shipRes.data.status, 'shipped');
    assert.ok(shipRes.data.trackingNumber);

    // 6. Seller creates a live show + auction listing & Socket.IO real-time bidding
    const showRes = await apiCall<{ id: string }>('/api/shows', {
      method: 'POST',
      token: sellerToken,
      body: JSON.stringify({
        title: `E2E Live Room ${suffix}`,
        category: 'Trading Cards',
        description: 'Live auction test',
        goLiveNow: true,
      }),
    });
    assert.equal(showRes.status, 201);
    const showId = showRes.data.id;

    const listingRes = await apiCall<{ id: string }>(`/api/shows/${showId}/listings`, {
      method: 'POST',
      token: sellerToken,
      body: JSON.stringify({
        title: 'Live Auction Slab',
        saleType: 'auction',
        startingBidCents: 500,
        durationSeconds: 10,
      }),
    });
    assert.equal(listingRes.status, 201);

    const sock = ioClient(baseUrl, { transports: ['websocket'] });
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Socket E2E timeout')), 5000);
      sock.on('connect', () => {
        sock.emit('show:join', { showId, userId: buyerReg.data.user.id });
      });
      sock.on('show:state', () => {
        sock.emit(
          'auction:start',
          { showId, listingId: listingRes.data.id, userId: sellerReg.data.user.id },
          (ack: { ok: boolean }) => assert.equal(ack.ok, true),
        );
      });
      sock.on('auction:started', () => {
        sock.emit(
          'auction:bid',
          { showId, userId: buyerReg.data.user.id, maxBidCents: 1200 },
          (ack: { ok: boolean }) => assert.equal(ack.ok, true),
        );
      });
      sock.on('auction:updated', (u: { auction: { currentBidCents: number; highBidderId: string } }) => {
        assert.equal(u.auction.currentBidCents, 500);
        assert.equal(u.auction.highBidderId, buyerReg.data.user.id);
        clearTimeout(t);
        sock.disconnect();
        resolve();
      });
    });

    // 7. Admin stats accessible with admin token
    const adminLogin = await apiCall<{ token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: 'admin@shopon.live', password: 'shopon1234' }),
    });
    assert.equal(adminLogin.status, 200);
    const adminStats = await apiCall<{ usersCount: number; ordersCount: number }>('/api/admin/stats', {
      token: adminLogin.data.token,
    });
    assert.equal(adminStats.status, 200);
    assert.ok(adminStats.data.usersCount >= 5);
    assert.ok(adminStats.data.ordersCount >= 1);
  } finally {
    io.close();
    server.close();
  }
});
