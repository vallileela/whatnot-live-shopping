import { v4 as uuidv4 } from 'uuid';
import { InternalAuctionState, Listing, PublicAuctionState } from '../types.js';

export const DEFAULT_AUCTION_DURATION_SECONDS = 60;
export const ANTI_SNIPE_THRESHOLD_MS = 5000;
export const ANTI_SNIPE_RESET_MS = 5000;
export const PLATFORM_FEE_RATE = 0.08; // 8% Whatnot-style marketplace fee
export const FLAT_SHIPPING_CENTS = 499; // $4.99 flat shipping

export interface BidPlacementResult {
  accepted: boolean;
  reason?: string;
  auction: PublicAuctionState;
  extended: boolean;
  outbidUserId?: string | null;
}

export type AuctionEndCallback = (endedAuction: InternalAuctionState) => void;

export function toPublicAuction(auction: InternalAuctionState, now = Date.now()): PublicAuctionState {
  const { highMaxBidCents: _hidden, ...rest } = auction;
  const minNextBidCents =
    auction.bidCount === 0
      ? auction.startingBidCents
      : auction.currentBidCents + auction.bidIncrementCents;

  return {
    ...rest,
    minNextBidCents,
    serverNow: now,
  };
}

/**
 * Pure state-transition logic for proxy/max bidding + anti-snipe extensions.
 * Separated from timers/Socket.IO for deterministic unit testing.
 */
export function applyBidToAuction(
  auction: InternalAuctionState,
  bidderId: string,
  bidderName: string,
  sellerId: string,
  maxBidCents: number,
  now = Date.now(),
): BidPlacementResult {
  if (auction.status !== 'live') {
    return { accepted: false, reason: 'Auction has already ended.', auction: toPublicAuction(auction), extended: false };
  }
  if (now >= auction.endsAt) {
    return { accepted: false, reason: 'Auction timer has expired.', auction: toPublicAuction(auction), extended: false };
  }
  if (bidderId === sellerId) {
    return { accepted: false, reason: 'Sellers cannot bid on their own items.', auction: toPublicAuction(auction), extended: false };
  }
  if (!Number.isInteger(maxBidCents) || maxBidCents <= 0) {
    return { accepted: false, reason: 'Bid must be a positive whole-cent amount.', auction: toPublicAuction(auction), extended: false };
  }

  const minRequired =
    auction.bidCount === 0
      ? auction.startingBidCents
      : auction.currentBidCents + auction.bidIncrementCents;

  // Case 1: Existing high bidder raises their own hidden max bid
  if (auction.highBidderId === bidderId) {
    if (maxBidCents <= auction.highMaxBidCents) {
      return {
        accepted: false,
        reason: `Your max bid is already $${(auction.highMaxBidCents / 100).toFixed(2)}.`,
        auction: toPublicAuction(auction),
        extended: false,
      };
    }
    auction.highMaxBidCents = maxBidCents;
    return {
      accepted: true,
      auction: toPublicAuction(auction),
      extended: false,
    };
  }

  if (maxBidCents < minRequired) {
    return {
      accepted: false,
      reason: `Minimum bid is $${(minRequired / 100).toFixed(2)}.`,
      auction: toPublicAuction(auction),
      extended: false,
    };
  }

  let outbidUserId: string | null = null;
  const previousHighBidder = auction.highBidderId;

  if (auction.bidCount === 0) {
    // First bid opens at startingBidCents regardless of higher maxBid
    auction.currentBidCents = auction.startingBidCents;
    auction.highBidderId = bidderId;
    auction.highBidderName = bidderName;
    auction.highMaxBidCents = maxBidCents;
    auction.bidCount = 1;
  } else if (maxBidCents > auction.highMaxBidCents) {
    // Challenger beats the incumbent's hidden max bid
    const nextPrice = Math.min(
      maxBidCents,
      auction.highMaxBidCents + auction.bidIncrementCents,
    );
    auction.currentBidCents = Math.max(nextPrice, minRequired);
    outbidUserId = previousHighBidder;
    auction.highBidderId = bidderId;
    auction.highBidderName = bidderName;
    auction.highMaxBidCents = maxBidCents;
    auction.bidCount += 1;
  } else {
    // Incumbent defends automatically using proxy max bid (incumbent wins ties)
    const defendedPrice = Math.min(
      auction.highMaxBidCents,
      maxBidCents + auction.bidIncrementCents,
    );
    auction.currentBidCents = Math.max(defendedPrice, maxBidCents);
    auction.bidCount += 1;
    outbidUserId = bidderId;
  }

  let extended = false;
  if (!auction.suddenDeath && auction.endsAt - now <= ANTI_SNIPE_THRESHOLD_MS) {
    auction.endsAt = now + ANTI_SNIPE_RESET_MS;
    auction.extendedCount += 1;
    extended = true;
  }

  return {
    accepted: true,
    auction: toPublicAuction(auction, now),
    extended,
    outbidUserId,
  };
}

export class AuctionEngine {
  private activeByShow = new Map<string, InternalAuctionState>();
  private timersByShow = new Map<string, NodeJS.Timeout>();
  private onEndCallback: AuctionEndCallback;

  constructor(onEndCallback: AuctionEndCallback) {
    this.onEndCallback = onEndCallback;
  }

  getActiveAuction(showId: string): PublicAuctionState | null {
    const auction = this.activeByShow.get(showId);
    return auction ? toPublicAuction(auction) : null;
  }

  listActiveAuctions(): PublicAuctionState[] {
    const out: PublicAuctionState[] = [];
    for (const auction of this.activeByShow.values()) {
      if (auction.status === 'live') {
        out.push(toPublicAuction(auction));
      }
    }
    return out;
  }

  startAuction(listing: Listing, now = Date.now()): PublicAuctionState {
    if (listing.saleType !== 'auction') {
      throw new Error('Only auction listings can be started on the auction stage.');
    }
    const existing = this.activeByShow.get(listing.showId);
    if (existing && existing.status === 'live') {
      throw new Error('An auction is already live in this show.');
    }

    const durationSeconds =
      listing.durationSeconds > 0 ? listing.durationSeconds : DEFAULT_AUCTION_DURATION_SECONDS;

    const state: InternalAuctionState = {
      id: uuidv4(),
      showId: listing.showId,
      listingId: listing.id,
      title: listing.title,
      description: listing.description,
      imageUrl: listing.imageUrl,
      startingBidCents: listing.startingBidCents,
      currentBidCents: listing.startingBidCents,
      bidIncrementCents: listing.bidIncrementCents,
      highBidderId: null,
      highBidderName: null,
      highMaxBidCents: 0,
      bidCount: 0,
      endsAt: now + durationSeconds * 1000,
      suddenDeath: listing.suddenDeath,
      extendedCount: 0,
      status: 'live',
      winnerId: null,
      winnerName: null,
      finalPriceCents: null,
    };

    this.activeByShow.set(listing.showId, state);
    this.scheduleExpiration(listing.showId, state.endsAt - now);
    return toPublicAuction(state, now);
  }

  placeBid(
    showId: string,
    bidderId: string,
    bidderName: string,
    sellerId: string,
    maxBidCents: number,
    now = Date.now(),
  ): BidPlacementResult {
    const auction = this.activeByShow.get(showId);
    if (!auction || auction.status !== 'live') {
      throw new Error('No active auction in this show.');
    }

    const result = applyBidToAuction(
      auction,
      bidderId,
      bidderName,
      sellerId,
      maxBidCents,
      now,
    );

    if (result.accepted && result.extended) {
      this.scheduleExpiration(showId, Math.max(0, auction.endsAt - now));
    }

    return result;
  }

  forceEnd(showId: string): PublicAuctionState | null {
    const auction = this.activeByShow.get(showId);
    if (!auction || auction.status !== 'live') return null;
    this.finalizeAuction(showId);
    return toPublicAuction(auction);
  }

  private scheduleExpiration(showId: string, delayMs: number): void {
    const prev = this.timersByShow.get(showId);
    if (prev) clearTimeout(prev);

    const timer = setTimeout(() => {
      this.finalizeAuction(showId);
    }, Math.max(10, delayMs));
    this.timersByShow.set(showId, timer);
  }

  private finalizeAuction(showId: string): void {
    const timer = this.timersByShow.get(showId);
    if (timer) {
      clearTimeout(timer);
      this.timersByShow.delete(showId);
    }

    const auction = this.activeByShow.get(showId);
    if (!auction || auction.status !== 'live') return;

    auction.status = 'ended';
    if (auction.highBidderId) {
      auction.winnerId = auction.highBidderId;
      auction.winnerName = auction.highBidderName;
      auction.finalPriceCents = auction.currentBidCents;
    }

    this.onEndCallback({ ...auction });
  }
}
