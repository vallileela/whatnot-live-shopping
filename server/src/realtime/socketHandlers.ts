import { Server, Socket } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import {
  db,
  getPlatformSettings,
  mapBidRow,
  mapChatRow,
  mapListingRow,
  mapShowRow,
  mapUserRow,
} from '../db.js';
import { ChatMessage, InternalAuctionState, Order } from '../types.js';
import {
  AuctionEngine,
  toPublicAuction,
} from './auctionEngine.js';
import { GiveawayEngine } from './giveawayEngine.js';
import { bindNotificationIO, pushNotification } from '../services/notifications.js';

export interface RoomContext {
  io: Server;
  auctionEngine: AuctionEngine;
  giveawayEngine: GiveawayEngine;
  getViewerCount: (showId: string) => number;
}

export function createOrderRecord(params: {
  showId: string;
  showTitle: string;
  listingId: string;
  listingTitle: string;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  saleType: 'auction' | 'bin';
  amountCents: number;
  shippingCents?: number;
  paymentIntentId?: string | null;
  shippingAddress?: string;
  selectedVariant?: string;
  chargeBuyerWallet?: boolean;
}): Order {
  const settings = getPlatformSettings();
  const shippingCents = params.shippingCents ?? settings.flatShippingCents;
  const platformFeeCents = Math.round(params.amountCents * settings.platformFeeRate);
  const sellerPayoutCents = Math.max(0, params.amountCents - platformFeeCents);
  const chargeWallet = params.chargeBuyerWallet !== false;
  const now = Date.now();

  const order: Order = {
    id: uuidv4(),
    showId: params.showId,
    showTitle: params.showTitle,
    listingId: params.listingId,
    listingTitle: params.listingTitle,
    buyerId: params.buyerId,
    buyerName: params.buyerName,
    sellerId: params.sellerId,
    sellerName: params.sellerName,
    saleType: params.saleType,
    amountCents: params.amountCents,
    shippingCents,
    platformFeeCents,
    sellerPayoutCents,
    status: 'processing',
    trackingNumber: null,
    paymentIntentId: params.paymentIntentId ?? null,
    shippingAddress: params.shippingAddress ?? '',
    selectedVariant: params.selectedVariant ?? '',
    refundReason: null,
    createdAt: now,
    updatedAt: now,
  };

  db.exec('BEGIN');
  try {
    db.prepare(`
      INSERT INTO orders (
        id, show_id, show_title, listing_id, listing_title,
        buyer_id, buyer_name, seller_id, seller_name, sale_type,
        amount_cents, shipping_cents, platform_fee_cents, seller_payout_cents,
        status, tracking_number, payment_intent_id, shipping_address, selected_variant,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      order.id,
      order.showId,
      order.showTitle,
      order.listingId,
      order.listingTitle,
      order.buyerId,
      order.buyerName,
      order.sellerId,
      order.sellerName,
      order.saleType,
      order.amountCents,
      order.shippingCents,
      order.platformFeeCents,
      order.sellerPayoutCents,
      order.status,
      order.trackingNumber,
      order.paymentIntentId,
      order.shippingAddress,
      order.selectedVariant,
      order.createdAt,
      order.updatedAt,
    );

    const totalCharge = order.amountCents + order.shippingCents;
    if (chargeWallet) {
      db.prepare('UPDATE users SET balance_cents = balance_cents - ? WHERE id = ?').run(
        totalCharge,
        order.buyerId,
      );
    }
    db.prepare('UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?').run(
      order.sellerPayoutCents,
      order.sellerId,
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return order;
}

function recordAcceptedBid(auctionId: string, showId: string, listingId: string, userId: string, username: string, amountCents: number): void {
  db.prepare(`
    INSERT INTO bids (id, auction_id, show_id, listing_id, user_id, username, amount_cents, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(uuidv4(), auctionId, showId, listingId, userId, username, amountCents, Date.now());
}

export function initRealtime(io: Server): RoomContext {
  bindNotificationIO(io);

  const showViewers = new Map<string, Set<string>>();
  const showHosts = new Map<string, string>();
  const pinnedListingByShow = new Map<string, string>();

  const getViewerCount = (showId: string): number => showViewers.get(showId)?.size ?? 0;

  const insertSystemChat = (showId: string, text: string): ChatMessage => {
    const msg: ChatMessage = {
      id: uuidv4(),
      showId,
      userId: 'system',
      username: 'SHOPON Live',
      roleBadge: 'system',
      text,
      createdAt: Date.now(),
    };
    db.prepare(`
      INSERT INTO chat_messages (id, show_id, user_id, username, role_badge, text, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(msg.id, msg.showId, msg.userId, msg.username, msg.roleBadge, msg.text, msg.createdAt);
    io.to(`show:${showId}`).emit('chat:message', msg);
    return msg;
  };

  const auctionEngine = new AuctionEngine((ended: InternalAuctionState) => {
    const publicState = toPublicAuction(ended);
    const showRow = db.prepare('SELECT * FROM shows WHERE id = ?').get(ended.showId) as Record<string, unknown> | undefined;
    const show = showRow ? mapShowRow(showRow, getViewerCount(ended.showId)) : null;

    if (ended.winnerId && ended.winnerName && ended.finalPriceCents !== null && show) {
      db.prepare("UPDATE listings SET status = 'sold', quantity = 0 WHERE id = ?").run(ended.listingId);
      const order = createOrderRecord({
        showId: show.id,
        showTitle: show.title,
        listingId: ended.listingId,
        listingTitle: ended.title,
        buyerId: ended.winnerId,
        buyerName: ended.winnerName,
        sellerId: show.sellerId,
        sellerName: show.sellerName,
        saleType: 'auction',
        amountCents: ended.finalPriceCents,
      });

      io.to(`show:${ended.showId}`).emit('auction:ended', {
        auction: publicState,
        order,
      });
      io.to('feed:lobby').emit('feed:auction', { showId: ended.showId, auction: null });

      pushNotification({
        userId: ended.winnerId,
        type: 'order',
        title: 'Auction Won!',
        body: `You won "${ended.title}" for $${(ended.finalPriceCents / 100).toFixed(2)}.`,
        link: '/orders',
      });
      pushNotification({
        userId: show.sellerId,
        type: 'order',
        title: 'Auction Sold!',
        body: `@${ended.winnerName} won "${ended.title}" for $${(ended.finalPriceCents / 100).toFixed(2)}.`,
        link: '/studio',
      });

      insertSystemChat(
        ended.showId,
        `SOLD! @${ended.winnerName} won "${ended.title}" for $${(ended.finalPriceCents / 100).toFixed(2)}!`,
      );
    } else {
      db.prepare("UPDATE listings SET status = 'unsold' WHERE id = ?").run(ended.listingId);
      io.to(`show:${ended.showId}`).emit('auction:ended', {
        auction: publicState,
        order: null,
      });
      io.to('feed:lobby').emit('feed:auction', { showId: ended.showId, auction: null });
      insertSystemChat(ended.showId, `Auction ended for "${ended.title}" with no bids.`);
    }

    const updatedListings = db
      .prepare('SELECT * FROM listings WHERE show_id = ? ORDER BY sort_order ASC')
      .all(ended.showId)
      .map((r) => mapListingRow(r as Record<string, unknown>));
    io.to(`show:${ended.showId}`).emit('listings:updated', updatedListings);
  });

  const giveawayEngine = new GiveawayEngine();

  const removeSocketFromShow = (socket: Socket, showId: string) => {
    socket.leave(`show:${showId}`);
    const viewers = showViewers.get(showId);
    if (viewers) {
      viewers.delete(socket.id);
      io.to(`show:${showId}`).emit('show:viewerCount', { showId, viewerCount: viewers.size });
      io.to('feed:lobby').emit('feed:viewerCount', { showId, viewerCount: viewers.size });
    }
    if (showHosts.get(showId) === socket.id) {
      showHosts.delete(showId);
      io.to(`show:${showId}`).emit('rtc:host-offline', { showId });
    }
  };

  io.on('connection', (socket) => {
    socket.data.joinedShows = new Set<string>();

    socket.on('feed:subscribe', () => {
      socket.join('feed:lobby');
    });

    socket.on('feed:unsubscribe', () => {
      socket.leave('feed:lobby');
    });

    socket.on('user:register-socket', (payload: { userId?: string }) => {
      if (payload?.userId) {
        socket.join(`user:${payload.userId}`);
      }
    });

    socket.on('show:join', (payload: { showId: string; userId?: string }) => {
      const { showId, userId } = payload;
      if (!showId) return;

      if (userId) socket.join(`user:${userId}`);
      socket.join(`show:${showId}`);
      (socket.data.joinedShows as Set<string>).add(showId);

      if (!showViewers.has(showId)) showViewers.set(showId, new Set());
      showViewers.get(showId)!.add(socket.id);

      const viewerCount = getViewerCount(showId);
      io.to(`show:${showId}`).emit('show:viewerCount', { showId, viewerCount });
      io.to('feed:lobby').emit('feed:viewerCount', { showId, viewerCount });

      const recentChat = db
        .prepare('SELECT * FROM chat_messages WHERE show_id = ? ORDER BY created_at DESC LIMIT 100')
        .all(showId)
        .reverse()
        .map((r) => mapChatRow(r as Record<string, unknown>));

      const listings = db
        .prepare('SELECT * FROM listings WHERE show_id = ? ORDER BY sort_order ASC')
        .all(showId)
        .map((r) => mapListingRow(r as Record<string, unknown>));

      const activeAuction = auctionEngine.getActiveAuction(showId);
      const recentBids = activeAuction
        ? db
            .prepare('SELECT * FROM bids WHERE auction_id = ? ORDER BY created_at DESC LIMIT 20')
            .all(activeAuction.id)
            .map((r) => mapBidRow(r as Record<string, unknown>))
        : [];

      const pinnedListingId = pinnedListingByShow.get(showId) ?? null;

      socket.emit('show:state', {
        showId,
        viewerCount,
        auction: activeAuction,
        bids: recentBids,
        giveaway: giveawayEngine.getGiveaway(showId),
        hasEnteredGiveaway: userId ? giveawayEngine.hasEntered(showId, userId) : false,
        pinnedListingId,
        listings,
        chat: recentChat,
        hostOnline: showHosts.has(showId),
      });
    });

    socket.on('show:leave', (payload: { showId: string }) => {
      if (!payload?.showId) return;
      (socket.data.joinedShows as Set<string>).delete(payload.showId);
      removeSocketFromShow(socket, payload.showId);
    });

    socket.on(
      'chat:send',
      (
        payload: { showId: string; userId: string; text: string; isQuestion?: boolean },
        ack?: (res: { ok: boolean; error?: string; message?: ChatMessage }) => void,
      ) => {
        const text = payload?.text?.trim();
        if (!payload?.showId || !payload?.userId || !text) {
          ack?.({ ok: false, error: 'Message cannot be empty.' });
          return;
        }

        const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.userId) as Record<string, unknown> | undefined;
        const showRow = db.prepare('SELECT * FROM shows WHERE id = ?').get(payload.showId) as Record<string, unknown> | undefined;
        if (!userRow || !showRow) {
          ack?.({ ok: false, error: 'Show or user session not found.' });
          return;
        }

        const user = mapUserRow(userRow);
        if (user.isBanned) {
          ack?.({ ok: false, error: 'Account is suspended from chat.' });
          return;
        }
        const show = mapShowRow(showRow);
        const isQuestion = Boolean(payload?.isQuestion);

        const msg: ChatMessage = {
          id: uuidv4(),
          showId: show.id,
          userId: user.id,
          username: user.username,
          roleBadge: user.id === show.sellerId ? 'host' : 'buyer',
          text: text.slice(0, 400),
          isQuestion,
          createdAt: Date.now(),
        };

        db.prepare(`
          INSERT INTO chat_messages (id, show_id, user_id, username, role_badge, text, is_question, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(msg.id, msg.showId, msg.userId, msg.username, msg.roleBadge, msg.text, isQuestion ? 1 : 0, msg.createdAt);

        io.to(`show:${show.id}`).emit('chat:message', msg);
        ack?.({ ok: true, message: msg });
      },
    );

    socket.on(
      'auction:start',
      (
        payload: { showId: string; listingId: string; userId: string },
        ack?: (res: { ok: boolean; error?: string }) => void,
      ) => {
        try {
          const showRow = db.prepare('SELECT * FROM shows WHERE id = ?').get(payload.showId) as Record<string, unknown> | undefined;
          const listingRow = db.prepare('SELECT * FROM listings WHERE id = ? AND show_id = ?').get(payload.listingId, payload.showId) as Record<string, unknown> | undefined;
          if (!showRow || !listingRow) throw new Error('Show or listing not found.');

          const show = mapShowRow(showRow);
          if (show.sellerId !== payload.userId) {
            throw new Error('Only the show host can start auctions.');
          }

          const listing = mapListingRow(listingRow);
          if (listing.status === 'sold') {
            throw new Error('This listing has already been sold.');
          }

          if (show.status !== 'live') {
            db.prepare("UPDATE shows SET status = 'live', started_at = COALESCE(started_at, ?) WHERE id = ?").run(
              Date.now(),
              show.id,
            );
          }

          const auctionState = auctionEngine.startAuction(listing);
          db.prepare("UPDATE listings SET status = 'live' WHERE id = ?").run(listing.id);

          io.to(`show:${show.id}`).emit('auction:started', auctionState);
          io.to('feed:lobby').emit('feed:auction', { showId: show.id, auction: auctionState });
          const updatedListings = db
            .prepare('SELECT * FROM listings WHERE show_id = ? ORDER BY sort_order ASC')
            .all(show.id)
            .map((r) => mapListingRow(r as Record<string, unknown>));
          io.to(`show:${show.id}`).emit('listings:updated', updatedListings);

          insertSystemChat(
            show.id,
            `Auction started: "${listing.title}" at $${(listing.startingBidCents / 100).toFixed(2)} (${listing.suddenDeath ? 'Sudden Death' : 'Anti-Snipe ON'})`,
          );

          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: err instanceof Error ? err.message : 'Failed to start auction' });
        }
      },
    );

    socket.on(
      'auction:bid',
      (
        payload: { showId: string; userId: string; maxBidCents: number },
        ack?: (res: { ok: boolean; error?: string }) => void,
      ) => {
        try {
          const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.userId) as Record<string, unknown> | undefined;
          const showRow = db.prepare('SELECT * FROM shows WHERE id = ?').get(payload.showId) as Record<string, unknown> | undefined;
          if (!userRow || !showRow) throw new Error('User or show not found.');

          const user = mapUserRow(userRow);
          if (user.isBanned) throw new Error('Account is suspended.');
          const show = mapShowRow(showRow);

          if (user.balanceCents < payload.maxBidCents) {
            throw new Error('Insufficient wallet balance for this bid.');
          }

          const result = auctionEngine.placeBid(
            show.id,
            user.id,
            user.username,
            show.sellerId,
            payload.maxBidCents,
          );

          if (!result.accepted) {
            ack?.({ ok: false, error: result.reason });
            return;
          }

          recordAcceptedBid(
            result.auction.id,
            show.id,
            result.auction.listingId,
            user.id,
            user.username,
            result.auction.currentBidCents,
          );

          if (result.outbidUserId && result.outbidUserId !== user.id) {
            pushNotification({
              userId: result.outbidUserId,
              type: 'bid',
              title: 'You were outbid!',
              body: `"${result.auction.title}" is now at $${(result.auction.currentBidCents / 100).toFixed(2)}.`,
              link: `/shows/${show.id}`,
            });
          }

          io.to(`show:${show.id}`).emit('auction:updated', {
            auction: result.auction,
            extended: result.extended,
            lastBidderName: result.auction.highBidderName,
          });
          io.to('feed:lobby').emit('feed:auction', { showId: show.id, auction: result.auction });
          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: err instanceof Error ? err.message : 'Bid rejected' });
        }
      },
    );

    socket.on(
      'demo:simulate-bid',
      (
        payload: { showId: string; excludeUserId?: string },
        ack?: (res: { ok: boolean; error?: string }) => void,
      ) => {
        try {
          const active = auctionEngine.getActiveAuction(payload.showId);
          const showRow = db.prepare('SELECT * FROM shows WHERE id = ?').get(payload.showId) as Record<string, unknown> | undefined;
          if (!active || active.status !== 'live' || !showRow) {
            throw new Error('No live auction to simulate.');
          }
          const show = mapShowRow(showRow);
          const botCandidates = db
            .prepare("SELECT * FROM users WHERE role = 'buyer' AND id != ? AND is_banned = 0")
            .all(show.sellerId) as Array<Record<string, unknown>>;
          const bots = botCandidates.map(mapUserRow);
          const bot =
            bots.find((b) => b.id !== active.highBidderId && b.id !== payload.excludeUserId) ??
            bots.find((b) => b.id !== active.highBidderId) ??
            bots[0];
          if (!bot) throw new Error('No demo buyer available.');

          const result = auctionEngine.placeBid(
            show.id,
            bot.id,
            bot.username,
            show.sellerId,
            active.minNextBidCents,
          );
          if (!result.accepted) {
            return ack?.({ ok: false, error: result.reason });
          }

          recordAcceptedBid(
            result.auction.id,
            show.id,
            result.auction.listingId,
            bot.id,
            bot.username,
            result.auction.currentBidCents,
          );

          io.to(`show:${show.id}`).emit('auction:updated', {
            auction: result.auction,
            extended: result.extended,
            lastBidderName: result.auction.highBidderName,
          });
          io.to('feed:lobby').emit('feed:auction', { showId: show.id, auction: result.auction });
          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: err instanceof Error ? err.message : 'Simulation failed' });
        }
      },
    );

    socket.on(
      'listing:pin',
      (
        payload: { showId: string; listingId: string | null; userId: string },
        ack?: (res: { ok: boolean; error?: string }) => void,
      ) => {
        const showRow = db.prepare('SELECT * FROM shows WHERE id = ?').get(payload.showId) as Record<string, unknown> | undefined;
        if (!showRow) {
          ack?.({ ok: false, error: 'Show not found' });
          return;
        }
        const show = mapShowRow(showRow);
        if (show.sellerId !== payload.userId) {
          ack?.({ ok: false, error: 'Only the host can pin items' });
          return;
        }
        if (payload.listingId) {
          pinnedListingByShow.set(show.id, payload.listingId);
        } else {
          pinnedListingByShow.delete(show.id);
        }
        io.to(`show:${show.id}`).emit('listing:pinned', { pinnedListingId: payload.listingId });
        ack?.({ ok: true });
      },
    );

    socket.on(
      'bin:buy',
      (
        payload: { showId: string; listingId: string; userId: string },
        ack?: (res: { ok: boolean; error?: string; order?: Order }) => void,
      ) => {
        try {
          const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.userId) as Record<string, unknown> | undefined;
          const showRow = db.prepare('SELECT * FROM shows WHERE id = ?').get(payload.showId) as Record<string, unknown> | undefined;
          const listingRow = db.prepare('SELECT * FROM listings WHERE id = ? AND show_id = ?').get(payload.listingId, payload.showId) as Record<string, unknown> | undefined;

          if (!userRow || !showRow || !listingRow) {
            throw new Error('Show, listing, or user not found.');
          }

          const user = mapUserRow(userRow);
          const show = mapShowRow(showRow);
          const listing = mapListingRow(listingRow);

          if (listing.saleType !== 'bin') {
            throw new Error('This item is auction-only.');
          }
          if (user.id === show.sellerId) {
            throw new Error('Sellers cannot buy their own BIN items.');
          }
          if (listing.quantity <= 0 || listing.status === 'sold') {
            throw new Error('Sold out!');
          }
          const totalCost = listing.priceCents + getPlatformSettings().flatShippingCents;
          if (user.balanceCents < totalCost) {
            throw new Error('Insufficient wallet balance.');
          }

          const updated = db
            .prepare("UPDATE listings SET quantity = quantity - 1, status = CASE WHEN quantity - 1 <= 0 THEN 'sold' ELSE status END WHERE id = ? AND quantity > 0")
            .run(listing.id);

          if (updated.changes === 0) {
            throw new Error('Sold out!');
          }

          if (listing.productId) {
            db.prepare('UPDATE products SET stock = MAX(0, stock - 1) WHERE id = ?').run(listing.productId);
          }

          const order = createOrderRecord({
            showId: show.id,
            showTitle: show.title,
            listingId: listing.id,
            listingTitle: listing.title,
            buyerId: user.id,
            buyerName: user.username,
            sellerId: show.sellerId,
            sellerName: show.sellerName,
            saleType: 'bin',
            amountCents: listing.priceCents,
          });

          const updatedListings = db
            .prepare('SELECT * FROM listings WHERE show_id = ? ORDER BY sort_order ASC')
            .all(show.id)
            .map((r) => mapListingRow(r as Record<string, unknown>));

          io.to(`show:${show.id}`).emit('listings:updated', updatedListings);
          io.to(`show:${show.id}`).emit('bin:purchased', { order });
          pushNotification({
            userId: show.sellerId,
            type: 'order',
            title: 'Live BIN Sale!',
            body: `@${user.username} purchased "${listing.title}".`,
            link: '/studio',
          });
          insertSystemChat(
            show.id,
            `@${user.username} bought "${listing.title}" (Buy It Now) for $${(listing.priceCents / 100).toFixed(2)}!`,
          );

          ack?.({ ok: true, order });
        } catch (err) {
          ack?.({ ok: false, error: err instanceof Error ? err.message : 'Purchase failed' });
        }
      },
    );

    socket.on(
      'giveaway:start',
      (
        payload: { showId: string; userId: string; title: string },
        ack?: (res: { ok: boolean; error?: string }) => void,
      ) => {
        const showRow = db.prepare('SELECT * FROM shows WHERE id = ?').get(payload.showId) as Record<string, unknown> | undefined;
        if (!showRow) return ack?.({ ok: false, error: 'Show not found' });
        const show = mapShowRow(showRow);
        if (show.sellerId !== payload.userId) {
          return ack?.({ ok: false, error: 'Only host can start giveaways' });
        }
        const giveaway = giveawayEngine.startGiveaway(show.id, payload.title);
        io.to(`show:${show.id}`).emit('giveaway:updated', giveaway);
        insertSystemChat(show.id, `GIVEAWAY OPEN: "${giveaway.title}" — tap to enter!`);
        ack?.({ ok: true });
      },
    );

    socket.on(
      'giveaway:enter',
      (
        payload: { showId: string; userId: string },
        ack?: (res: { ok: boolean; error?: string }) => void,
      ) => {
        try {
          const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.userId) as Record<string, unknown> | undefined;
          if (!userRow) throw new Error('User not found');
          const user = mapUserRow(userRow);
          const giveaway = giveawayEngine.enterGiveaway(payload.showId, user.id, user.username);
          io.to(`show:${payload.showId}`).emit('giveaway:updated', giveaway);
          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: err instanceof Error ? err.message : 'Could not enter giveaway' });
        }
      },
    );

    socket.on(
      'giveaway:draw',
      (
        payload: { showId: string; userId: string },
        ack?: (res: { ok: boolean; error?: string }) => void,
      ) => {
        try {
          const showRow = db.prepare('SELECT * FROM shows WHERE id = ?').get(payload.showId) as Record<string, unknown> | undefined;
          if (!showRow) throw new Error('Show not found');
          const show = mapShowRow(showRow);
          if (show.sellerId !== payload.userId) throw new Error('Only host can draw winner');
          const giveaway = giveawayEngine.drawWinner(show.id);
          io.to(`show:${show.id}`).emit('giveaway:updated', giveaway);
          if (giveaway.winnerName) {
            insertSystemChat(show.id, `GIVEAWAY WINNER: Congratulations @${giveaway.winnerName} (${giveaway.title})!`);
          } else {
            insertSystemChat(show.id, `Giveaway "${giveaway.title}" closed with 0 entries.`);
          }
          ack?.({ ok: true });
        } catch (err) {
          ack?.({ ok: false, error: err instanceof Error ? err.message : 'Draw failed' });
        }
      },
    );

    // WebRTC peer-to-peer signaling for live video broadcast
    socket.on('rtc:host-ready', (payload: { showId: string }) => {
      if (!payload?.showId) return;
      showHosts.set(payload.showId, socket.id);
      socket.to(`show:${payload.showId}`).emit('rtc:host-online', {
        showId: payload.showId,
        hostSocketId: socket.id,
      });
    });

    socket.on('rtc:host-stop', (payload: { showId: string }) => {
      if (!payload?.showId) return;
      if (showHosts.get(payload.showId) === socket.id) {
        showHosts.delete(payload.showId);
        socket.to(`show:${payload.showId}`).emit('rtc:host-offline', { showId: payload.showId });
      }
    });

    socket.on('rtc:watcher-join', (payload: { showId: string }) => {
      const hostSocketId = showHosts.get(payload.showId);
      if (hostSocketId && hostSocketId !== socket.id) {
        io.to(hostSocketId).emit('rtc:watcher-join', {
          showId: payload.showId,
          watcherSocketId: socket.id,
        });
      }
    });

    socket.on('rtc:offer', (payload: { targetSocketId: string; sdp: unknown }) => {
      io.to(payload.targetSocketId).emit('rtc:offer', {
        fromSocketId: socket.id,
        sdp: payload.sdp,
      });
    });

    socket.on('rtc:answer', (payload: { targetSocketId: string; sdp: unknown }) => {
      io.to(payload.targetSocketId).emit('rtc:answer', {
        fromSocketId: socket.id,
        sdp: payload.sdp,
      });
    });

    socket.on('rtc:ice-candidate', (payload: { targetSocketId: string; candidate: unknown }) => {
      io.to(payload.targetSocketId).emit('rtc:ice-candidate', {
        fromSocketId: socket.id,
        candidate: payload.candidate,
      });
    });

    socket.on('disconnect', () => {
      const joined = socket.data.joinedShows as Set<string> | undefined;
      if (!joined) return;
      for (const showId of joined) {
        removeSocketFromShow(socket, showId);
      }
    });
  });

  return { io, auctionEngine, giveawayEngine, getViewerCount };
}
