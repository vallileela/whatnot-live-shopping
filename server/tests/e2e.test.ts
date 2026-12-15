import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import { Server } from 'socket.io';
import { io as ioClient } from '../../client/node_modules/socket.io-client/build/esm/index.js';
import { db, seedIfEmpty } from '../src/db.ts';
import { initRealtime } from '../src/realtime/socketHandlers.ts';
import { authRouter } from '../src/routes/auth.ts';
import { createShowsRouter } from '../src/routes/shows.ts';
import { ordersRouter } from '../src/routes/orders.ts';
import { productsRouter } from '../src/routes/products.ts';
import { createFeedRouter } from '../src/routes/feed.ts';
import { cartRouter } from '../src/routes/cart.ts';
import { createAdminRouter } from '../src/routes/admin.ts';
import { createSocialRouter } from '../src/routes/social.ts';
import { UPLOADS_DIR, uploadsRouter } from '../src/routes/uploads.ts';

seedIfEmpty();

test('SHOPON end-to-end buyer, seller, checkout, live auction, and admin workflow', async () => {
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: true } });
  const ctx = initRealtime(io);

  app.use(express.json());
  app.use('/uploads', express.static(UPLOADS_DIR, { acceptRanges: true }));
  app.use('/api/auth', authRouter);
  app.use('/api/shows', createShowsRouter(ctx));
  app.use('/api/orders', ordersRouter);
  app.use('/api', productsRouter);
  app.use('/api', createFeedRouter(ctx));
  app.use('/api', createSocialRouter(ctx));
  app.use('/api', cartRouter);
  app.use('/api', uploadsRouter);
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

  const uploadedFiles: string[] = [];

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

    // 3. Seller uploads an image + MP4 demo video from device and creates a product
    const imgForm = new FormData();
    imgForm.append('file', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], { type: 'image/png' }), 'card.png');
    const imgUp = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${sellerToken}` },
      body: imgForm,
    });
    assert.equal(imgUp.status, 201);
    const imgMeta = (await imgUp.json()) as { url: string; kind: string; filename: string };
    assert.equal(imgMeta.kind, 'image');
    uploadedFiles.push(imgMeta.filename);

    const mp4Bytes = Buffer.concat([Buffer.from('00000018667479706d703432', 'hex'), Buffer.alloc(64, 1)]);
    const vidForm = new FormData();
    vidForm.append('file', new Blob([mp4Bytes], { type: 'video/mp4' }), 'demo.mp4');
    const vidUp = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${sellerToken}` },
      body: vidForm,
    });
    assert.equal(vidUp.status, 201);
    const vidMeta = (await vidUp.json()) as { url: string; kind: string; filename: string };
    assert.equal(vidMeta.kind, 'video');
    uploadedFiles.push(vidMeta.filename);

    // Verify uploaded video streams with HTTP 206 byte-range support
    const rangeRes = await fetch(`${baseUrl}${vidMeta.url}`, { headers: { Range: 'bytes=0-15' } });
    assert.equal(rangeRes.status, 206);

    const prodRes = await apiCall<{ id: string; stock: number; videoUrl: string; mediaUrls: string[] }>('/api/products', {
      method: 'POST',
      token: sellerToken,
      body: JSON.stringify({
        title: `E2E Grail Card ${suffix}`,
        description: 'Mint slab',
        category: 'Trading Cards',
        imageUrl: imgMeta.url,
        videoUrl: vidMeta.url,
        mediaUrls: [imgMeta.url],
        priceCents: 2500,
        stock: 3,
      }),
    });
    assert.equal(prodRes.status, 201);
    assert.equal(prodRes.data.videoUrl, vidMeta.url);
    const productId = prodRes.data.id;

    // 4. Vertical Feed (including Videos filter) includes the new product, and Buyer can like + comment
    const videosFeedRes = await apiCall<Array<{ targetId: string; videoUrl: string }>>('/api/feed?category=Videos', {
      token: buyerToken,
    });
    assert.equal(videosFeedRes.status, 200);
    assert.ok(videosFeedRes.data.some((f) => f.targetId === productId && f.videoUrl === vidMeta.url));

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
    assert.equal(confirmOk.data.orders[0].status, 'processing');

    const prodAfterConfirm = await apiCall<{ stock: number }>(`/api/products/${productId}`);
    assert.equal(prodAfterConfirm.data.stock, 1);

    // Seller updates shipping status -> packed (no fake tracking generated!)
    const packRes = await apiCall<{ status: string; trackingNumber: string | null }>(
      `/api/orders/${confirmOk.data.orders[0].id}/status`,
      {
        method: 'PATCH',
        token: sellerToken,
        body: JSON.stringify({ status: 'packed' }),
      },
    );
    assert.equal(packRes.status, 200);
    assert.equal(packRes.data.status, 'packed');
    assert.equal(packRes.data.trackingNumber, null);

    // Seller creates a shipment with actual courier + tracking
    const shipCreate = await apiCall<{ carrierName: string; trackingNumber: string }>(
      `/api/orders/${confirmOk.data.orders[0].id}/shipments`,
      {
        method: 'POST',
        token: sellerToken,
        body: JSON.stringify({ provider: 'manual', carrierName: 'BlueDart', trackingNumber: `BD998877${suffix}` }),
      },
    );
    assert.equal(shipCreate.status, 201);
    assert.equal(shipCreate.data.carrierName, 'BlueDart');
    assert.equal(shipCreate.data.trackingNumber, `BD998877${suffix}`);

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

    const listingRes = await apiCall<{ id: string; durationSeconds: number }>(`/api/shows/${showId}/listings`, {
      method: 'POST',
      token: sellerToken,
      body: JSON.stringify({
        title: 'Live Auction Slab',
        saleType: 'auction',
        startingBidCents: 500,
      }),
    });
    assert.equal(listingRes.status, 201);
    assert.equal(listingRes.data.durationSeconds, 60);

    // Connect two buyers simultaneously and verify synchronized 60s countdown + shared bid updates
    const sock = ioClient(baseUrl, { transports: ['websocket'] });
    const sock2 = ioClient(baseUrl, { transports: ['websocket'] });
    let buyer1EndsAt = 0;
    let buyer2EndsAt = 0;

    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Socket E2E timeout')), 5000);
      let joinedCount = 0;
      let startedTriggered = false;
      const maybeStart = () => {
        joinedCount += 1;
        if (joinedCount === 2 && !startedTriggered) {
          startedTriggered = true;
          sock.emit(
            'auction:start',
            { showId, listingId: listingRes.data.id, userId: sellerReg.data.user.id },
            (ack: { ok: boolean }) => assert.equal(ack.ok, true),
          );
        }
      };

      sock.on('connect', () => sock.emit('show:join', { showId, userId: buyerReg.data.user.id }));
      sock2.on('connect', () => sock2.emit('show:join', { showId }));
      sock.on('show:state', maybeStart);
      sock2.on('show:state', maybeStart);

      sock2.on('auction:started', (a: { endsAt: number; serverNow?: number }) => {
        buyer2EndsAt = a.endsAt;
      });
      sock.on('auction:started', (a: { endsAt: number; serverNow?: number }) => {
        buyer1EndsAt = a.endsAt;
        assert.ok(a.serverNow && Math.abs(a.endsAt - a.serverNow - 60_000) < 500, 'Default auction duration must be 60s');
        sock.emit(
          'auction:bid',
          { showId, userId: buyerReg.data.user.id, maxBidCents: 1200 },
          (ack: { ok: boolean }) => assert.equal(ack.ok, true),
        );
      });

      let updatedCount = 0;
      const onUpdated = (u: { auction: { currentBidCents: number; highBidderId: string; endsAt: number } }) => {
        assert.equal(u.auction.currentBidCents, 500);
        assert.equal(u.auction.highBidderId, buyerReg.data.user.id);
        updatedCount += 1;
        if (updatedCount >= 2) {
          assert.equal(buyer1EndsAt, buyer2EndsAt, 'Both buyers must receive identical backend endsAt');
          clearTimeout(t);
          sock.disconnect();
          sock2.disconnect();
          resolve();
        }
      };
      sock.on('auction:updated', onUpdated);
      sock2.on('auction:updated', onUpdated);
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

    // 8. LiveKit streaming token RBAC & JWT issuance
    const prevLk = {
      url: process.env.LIVEKIT_URL,
      key: process.env.LIVEKIT_API_KEY,
      secret: process.env.LIVEKIT_API_SECRET,
    };
    try {
      delete process.env.LIVEKIT_URL;
      delete process.env.LIVEKIT_API_KEY;
      delete process.env.LIVEKIT_API_SECRET;

      const buyerPublishBlocked = await apiCall<{ error: string }>(`/api/shows/${showId}/video-token`, {
        method: 'POST',
        token: buyerToken,
        body: JSON.stringify({ mode: 'publish' }),
      });
      assert.equal(buyerPublishBlocked.status, 403);

      const unconfiguredRes = await apiCall<{ code: string }>(`/api/shows/${showId}/video-token`, {
        method: 'POST',
        token: sellerToken,
        body: JSON.stringify({ mode: 'publish' }),
      });
      assert.equal(unconfiguredRes.status, 503);
      assert.equal(unconfiguredRes.data.code, 'LIVEKIT_NOT_CONFIGURED');

      process.env.LIVEKIT_URL = 'wss://test-shopon.livekit.cloud';
      process.env.LIVEKIT_API_KEY = 'devkey';
      process.env.LIVEKIT_API_SECRET = 'secret_for_e2e_unit_test_only_1234567890';

      const hostLk = await apiCall<{ provider: string; role: string; roomId: string; url: string; token: string }>(
        `/api/shows/${showId}/video-token`,
        { method: 'POST', token: sellerToken, body: JSON.stringify({ mode: 'publish' }) },
      );
      assert.equal(hostLk.status, 200);
      assert.equal(hostLk.data.provider, 'livekit');
      assert.equal(hostLk.data.role, 'host');
      assert.equal(hostLk.data.roomId, `show:${showId}`);
      const hostClaims = JSON.parse(Buffer.from(hostLk.data.token.split('.')[1], 'base64url').toString('utf8')) as {
        video: { room: string; canPublish: boolean; canSubscribe: boolean };
      };
      assert.equal(hostClaims.video.room, `show:${showId}`);
      assert.equal(hostClaims.video.canPublish, true);
      assert.equal(hostClaims.video.canSubscribe, true);

      const viewerLk = await apiCall<{ role: string; token: string }>(`/api/shows/${showId}/video-token`, {
        method: 'POST',
        token: buyerToken,
        body: JSON.stringify({ mode: 'subscribe' }),
      });
      assert.equal(viewerLk.status, 200);
      assert.equal(viewerLk.data.role, 'viewer');
      const viewerClaims = JSON.parse(Buffer.from(viewerLk.data.token.split('.')[1], 'base64url').toString('utf8')) as {
        video: { room: string; canPublish: boolean; canSubscribe: boolean };
      };
      assert.equal(viewerClaims.video.canPublish, false);
      assert.equal(viewerClaims.video.canSubscribe, true);
    } finally {
      if (prevLk.url !== undefined) process.env.LIVEKIT_URL = prevLk.url;
      else delete process.env.LIVEKIT_URL;
      if (prevLk.key !== undefined) process.env.LIVEKIT_API_KEY = prevLk.key;
      else delete process.env.LIVEKIT_API_KEY;
      if (prevLk.secret !== undefined) process.env.LIVEKIT_API_SECRET = prevLk.secret;
      else delete process.env.LIVEKIT_API_SECRET;
    }

    ctx.auctionEngine.forceEnd(showId);

    // 7. Forgot password + Reset password flow
    const forgotRes = await apiCall<{ ok: boolean; sandboxResetCode?: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ identifier: `e2ebuyer_${suffix}` }),
    });
    assert.equal(forgotRes.status, 200);
    assert.ok(forgotRes.data.sandboxResetCode);

    const resetRes = await apiCall<{ ok: boolean }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({
        identifier: `e2ebuyer_${suffix}`,
        code: forgotRes.data.sandboxResetCode,
        newPassword: 'newpassword123',
      }),
    });
    assert.equal(resetRes.status, 200);

    // 8. Saved Address + Product Q&A + Direct Message + Order Cancellation/Refund + Report
    const addrRes = await apiCall<{ id: string }>('/api/addresses', {
      method: 'POST',
      token: buyerToken,
      body: JSON.stringify({
        label: 'Work',
        fullName: 'E2E Buyer',
        line1: '100 Market St',
        city: 'SF',
        state: 'CA',
        postalCode: '94105',
      }),
    });
    assert.equal(addrRes.status, 201);

    const qRes = await apiCall<{ id: string }>(`/api/products/${productId}/questions`, {
      method: 'POST',
      token: buyerToken,
      body: JSON.stringify({ question: 'Does this ship today?' }),
    });
    assert.equal(qRes.status, 201);
    const ansRes = await apiCall<{ answer: string }>(`/api/questions/${qRes.data.id}/answer`, {
      method: 'PATCH',
      token: sellerToken,
      body: JSON.stringify({ answer: 'Yes, packed same day!' }),
    });
    assert.equal(ansRes.status, 200);
    assert.equal(ansRes.data.answer, 'Yes, packed same day!');

    const dmRes = await apiCall<{ id: string }>('/api/messages', {
      method: 'POST',
      token: buyerToken,
      body: JSON.stringify({ receiverId: sellerReg.data.user.id, text: 'Hello host!' }),
    });
    assert.equal(dmRes.status, 201);

    const repRes = await apiCall<{ id: string }>('/api/reports', {
      method: 'POST',
      token: buyerToken,
      body: JSON.stringify({ targetType: 'product', targetId: productId, reason: 'E2E moderation check' }),
    });
    assert.equal(repRes.status, 201);

    // Buyer buys another unit in cart -> cancels order -> refunded + stock restored
    await apiCall('/api/cart', {
      method: 'POST',
      token: buyerToken,
      body: JSON.stringify({ productId, quantity: 1 }),
    });
    const intent2 = await apiCall<{ paymentIntent: { id: string } }>('/api/checkout/intent', {
      method: 'POST',
      token: buyerToken,
      body: JSON.stringify({ methodLabel: 'Test Card' }),
    });
    const conf2 = await apiCall<{ orders: Array<{ id: string }> }>('/api/checkout/confirm', {
      method: 'POST',
      token: buyerToken,
      body: JSON.stringify({ paymentIntentId: intent2.data.paymentIntent.id }),
    });
    assert.equal(conf2.status, 200);
    const cancelRes = await apiCall<{ status: string }>(`/api/orders/${conf2.data.orders[0].id}/cancel`, {
      method: 'POST',
      token: buyerToken,
      body: JSON.stringify({ reason: 'Changed mind in E2E test' }),
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.data.status, 'cancelled');

    // 9. Buyer rates & reviews seller + Integrations status check
    const revRes = await apiCall<{ rating: number }>(`/api/sellers/${sellerReg.data.user.id}/reviews`, {
      method: 'POST',
      token: buyerToken,
      body: JSON.stringify({ rating: 5, comment: 'Fast dispatch and well packed!', orderId: confirmOk.data.orders[0].id }),
    });
    assert.equal(revRes.status, 201);
    assert.equal(revRes.data.rating, 5);

    const sellerProfile = await apiCall<{ avgRating: number; reviewCount: number }>(
      `/api/sellers/${sellerReg.data.user.id}`,
    );
    assert.equal(sellerProfile.data.avgRating, 5);
    assert.equal(sellerProfile.data.reviewCount, 1);

    const cfgRes = await apiCall<{ integrations: { razorpayConfigured: boolean; shiprocketConfigured: boolean } }>(
      '/api/config/integrations',
    );
    assert.equal(cfgRes.status, 200);
    assert.equal(typeof cfgRes.data.integrations.razorpayConfigured, 'boolean');
  } finally {
    db.prepare('DELETE FROM seller_reviews WHERE buyer_name LIKE ?').run('e2e%');
    db.prepare('DELETE FROM shipments WHERE order_id IN (SELECT id FROM orders WHERE buyer_name LIKE ? OR seller_name LIKE ?)').run('e2e%', 'e2e%');
    db.prepare('DELETE FROM reports WHERE reporter_name LIKE ?').run('e2e%');
    db.prepare('DELETE FROM direct_messages WHERE sender_id IN (SELECT id FROM users WHERE username LIKE ?) OR receiver_id IN (SELECT id FROM users WHERE username LIKE ?)').run('e2e%', 'e2e%');
    db.prepare('DELETE FROM product_questions WHERE buyer_name LIKE ?').run('e2e%');
    db.prepare('DELETE FROM addresses WHERE user_id IN (SELECT id FROM users WHERE username LIKE ?)').run('e2e%');
    db.prepare('DELETE FROM suspicious_events WHERE username LIKE ?').run('e2e%');
    db.prepare('DELETE FROM bids WHERE username LIKE ?').run('e2e%');
    db.prepare('DELETE FROM chat_messages WHERE username LIKE ?').run('e2e%');
    db.prepare('DELETE FROM feed_comments WHERE username LIKE ?').run('e2e%');
    db.prepare('DELETE FROM feed_likes WHERE user_id IN (SELECT id FROM users WHERE username LIKE ?)').run('e2e%');
    db.prepare('DELETE FROM notifications WHERE user_id IN (SELECT id FROM users WHERE username LIKE ?)').run('e2e%');
    db.prepare('DELETE FROM orders WHERE buyer_name LIKE ? OR seller_name LIKE ?').run('e2e%', 'e2e%');
    db.prepare('DELETE FROM products WHERE seller_name LIKE ?').run('e2e%');
    db.prepare('DELETE FROM shows WHERE seller_name LIKE ?').run('e2e%');
    db.prepare('DELETE FROM users WHERE username LIKE ?').run('e2e%');
    for (const f of uploadedFiles) {
      fs.rmSync(path.join(UPLOADS_DIR, f), { force: true });
    }
    io.close();
    server.close();
  }
});
