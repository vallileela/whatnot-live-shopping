export type UserRole = 'buyer' | 'seller';

export interface User {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
  balanceCents: number;
  role: UserRole;
}

export type ShowStatus = 'upcoming' | 'live' | 'ended';

export interface Show {
  id: string;
  sellerId: string;
  sellerName: string;
  title: string;
  category: string;
  description: string;
  status: ShowStatus;
  thumbnailUrl: string;
  scheduledAt: number;
  startedAt: number | null;
  viewerCount: number;
}

export type SaleType = 'auction' | 'bin';
export type ListingStatus = 'queued' | 'live' | 'sold' | 'unsold';

export interface Listing {
  id: string;
  showId: string;
  title: string;
  description: string;
  imageUrl: string;
  saleType: SaleType;
  startingBidCents: number;
  bidIncrementCents: number;
  priceCents: number;
  quantity: number;
  durationSeconds: number;
  suddenDeath: boolean;
  status: ListingStatus;
  sortOrder: number;
}

export interface InternalAuctionState {
  id: string;
  showId: string;
  listingId: string;
  title: string;
  description: string;
  imageUrl: string;
  startingBidCents: number;
  currentBidCents: number;
  bidIncrementCents: number;
  highBidderId: string | null;
  highBidderName: string | null;
  highMaxBidCents: number;
  bidCount: number;
  endsAt: number;
  suddenDeath: boolean;
  extendedCount: number;
  status: 'live' | 'ended';
  winnerId: string | null;
  winnerName: string | null;
  finalPriceCents: number | null;
}

export type PublicAuctionState = Omit<InternalAuctionState, 'highMaxBidCents'> & {
  minNextBidCents: number;
};

export interface BidRecord {
  id: string;
  auctionId: string;
  userId: string;
  username: string;
  amountCents: number;
  maxBidCents: number;
  createdAt: number;
}

export interface Order {
  id: string;
  showId: string;
  showTitle: string;
  listingId: string;
  listingTitle: string;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  saleType: SaleType;
  amountCents: number;
  shippingCents: number;
  platformFeeCents: number;
  sellerPayoutCents: number;
  status: 'paid' | 'shipped';
  createdAt: number;
}

export interface Giveaway {
  id: string;
  showId: string;
  title: string;
  status: 'open' | 'drawn';
  entryCount: number;
  winnerId: string | null;
  winnerName: string | null;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  showId: string;
  userId: string;
  username: string;
  roleBadge: 'host' | 'buyer' | 'system';
  text: string;
  createdAt: number;
}
