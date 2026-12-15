import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBidToAuction, AuctionEngine, DEFAULT_AUCTION_DURATION_SECONDS } from '../src/realtime/auctionEngine.ts';
import type { InternalAuctionState, Listing } from '../src/types.ts';

function makeAuction(overrides: Partial<InternalAuctionState> = {}): InternalAuctionState {
  const now = 1_000_000;
  return {
    id: 'auc-1',
    showId: 'show-1',
    listingId: 'item-1',
    title: 'Charizard PSA 10',
    description: 'Slab',
    imageUrl: '',
    startingBidCents: 100,
    currentBidCents: 100,
    bidIncrementCents: 100,
    highBidderId: null,
    highBidderName: null,
    highMaxBidCents: 0,
    bidCount: 0,
    endsAt: now + 15_000,
    suddenDeath: false,
    extendedCount: 0,
    status: 'live',
    winnerId: null,
    winnerName: null,
    finalPriceCents: null,
    ...overrides,
  };
}

test('proxy bidding: opening bid starts at startingBidCents even with high max bid', () => {
  const auction = makeAuction();
  const res = applyBidToAuction(auction, 'buyer-1', 'alex', 'seller-1', 2000, 1_001_000);
  assert.equal(res.accepted, true);
  assert.equal(res.auction.currentBidCents, 100);
  assert.equal(res.auction.highBidderId, 'buyer-1');
  assert.equal(res.auction.minNextBidCents, 200);
});

test('proxy bidding: incumbent automatically defends against lower challenger max bid', () => {
  const auction = makeAuction();
  applyBidToAuction(auction, 'buyer-1', 'alex', 'seller-1', 2000, 1_001_000);
  const res = applyBidToAuction(auction, 'buyer-2', 'maya', 'seller-1', 1000, 1_002_000);

  assert.equal(res.accepted, true);
  assert.equal(res.auction.highBidderId, 'buyer-1');
  assert.equal(res.auction.currentBidCents, 1100);
  assert.equal(res.outbidUserId, 'buyer-2');
});

test('proxy bidding: challenger overtakes incumbent when max bid exceeds incumbent max', () => {
  const auction = makeAuction();
  applyBidToAuction(auction, 'buyer-1', 'alex', 'seller-1', 1500, 1_001_000);
  const res = applyBidToAuction(auction, 'buyer-2', 'maya', 'seller-1', 2500, 1_002_000);

  assert.equal(res.accepted, true);
  assert.equal(res.auction.highBidderId, 'buyer-2');
  assert.equal(res.auction.currentBidCents, 1600);
  assert.equal(res.outbidUserId, 'buyer-1');
});

test('anti-snipe extends timer to +5s when bid placed in final 5s (non-sudden-death)', () => {
  const auction = makeAuction({ endsAt: 1_015_000, suddenDeath: false });
  const bidTime = 1_013_000; // 2s remaining
  const res = applyBidToAuction(auction, 'buyer-1', 'alex', 'seller-1', 500, bidTime);

  assert.equal(res.accepted, true);
  assert.equal(res.extended, true);
  assert.equal(res.auction.endsAt, bidTime + 5000);
  assert.equal(res.auction.extendedCount, 1);
});

test('sudden death never extends timer on last-second bid', () => {
  const auction = makeAuction({ endsAt: 1_015_000, suddenDeath: true });
  const bidTime = 1_014_500; // 0.5s remaining
  const res = applyBidToAuction(auction, 'buyer-1', 'alex', 'seller-1', 500, bidTime);

  assert.equal(res.accepted, true);
  assert.equal(res.extended, false);
  assert.equal(res.auction.endsAt, 1_015_000);
});

test('seller cannot bid on own auction', () => {
  const auction = makeAuction();
  const res = applyBidToAuction(auction, 'seller-1', 'cardvault_live', 'seller-1', 500, 1_001_000);
  assert.equal(res.accepted, false);
  assert.match(res.reason ?? '', /cannot bid/i);
});

test('auction engine defaults duration to 60s and emits authoritative serverNow', () => {
  assert.equal(DEFAULT_AUCTION_DURATION_SECONDS, 60);
  const engine = new AuctionEngine(() => {});
  const startNow = 2_000_000;
  const listing: Listing = {
    id: 'item-default',
    showId: 'show-sync',
    productId: null,
    title: 'Synchronized Grail',
    description: 'Default 60s test',
    imageUrl: '',
    saleType: 'auction',
    startingBidCents: 100,
    bidIncrementCents: 100,
    priceCents: 0,
    quantity: 1,
    durationSeconds: 0, // falls back to DEFAULT_AUCTION_DURATION_SECONDS (60s)
    suddenDeath: false,
    status: 'queued',
    sortOrder: 1,
  };

  const started = engine.startAuction(listing, startNow);
  assert.equal(started.serverNow, startNow);
  assert.equal(started.endsAt, startNow + 60_000);
  engine.forceEnd('show-sync');
});
