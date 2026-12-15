export type UserRole = 'buyer' | 'seller' | 'admin';

export interface User {
  id: string;
  username: string;
  email: string;
  displayName: string;
  avatarColor: string;
  bio: string;
  storeName: string;
  storeLocation: string;
  shippingPolicy: string;
  isVerified: boolean;
  balanceCents: number;
  role: UserRole;
  isBanned: boolean;
  createdAt: number;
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
  videoUrl: string;
  scheduledAt: number;
  startedAt: number | null;
  viewerCount: number;
}

export type SaleType = 'auction' | 'bin';
export type ListingStatus = 'queued' | 'live' | 'sold' | 'unsold';

export interface Listing {
  id: string;
  showId: string;
  productId?: string | null;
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

export interface ProductSpec {
  label: string;
  value: string;
}

export interface Product {
  id: string;
  sellerId: string;
  sellerName: string;
  title: string;
  description: string;
  category: string;
  imageUrl: string;
  videoUrl: string;
  mediaUrls: string[];
  colors: string[];
  sizes: string[];
  specs: ProductSpec[];
  status: 'published' | 'draft';
  priceCents: number;
  stock: number;
  isActive: boolean;
  createdAt: number;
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
  serverNow?: number;
};

export interface BidRecord {
  id: string;
  auctionId: string;
  showId: string;
  listingId: string;
  userId: string;
  username: string;
  amountCents: number;
  createdAt: number;
}

export type OrderStatus =
  | 'paid'
  | 'processing'
  | 'packed'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'refunded';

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
  status: OrderStatus;
  trackingNumber: string | null;
  paymentIntentId: string | null;
  shippingAddress: string;
  selectedVariant: string;
  refundReason: string | null;
  createdAt: number;
  updatedAt: number;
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
  isQuestion?: boolean;
  createdAt: number;
}

export interface FeedItem {
  id: string;
  kind: 'show' | 'product';
  targetId: string;
  showId?: string;
  productId?: string;
  sellerId: string;
  sellerName: string;
  sellerAvatarColor: string;
  title: string;
  description: string;
  category: string;
  imageUrl: string;
  videoUrl: string;
  mediaUrls?: string[];
  priceCents: number;
  isLive: boolean;
  showStatus?: ShowStatus;
  viewerCount: number;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  wishlistedByMe: boolean;
  followingSeller: boolean;
  activeAuction: PublicAuctionState | null;
}

export interface FeedComment {
  id: string;
  targetId: string;
  userId: string;
  username: string;
  text: string;
  createdAt: number;
}

export interface CartItem {
  id: string;
  userId: string;
  productId: string;
  title: string;
  imageUrl: string;
  priceCents: number;
  quantity: number;
  stock: number;
  sellerId: string;
  sellerName: string;
  selectedColor: string;
  selectedSize: string;
}

export interface ShippingAddress {
  id: string;
  userId: string;
  label: string;
  fullName: string;
  phone: string;
  line1: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
  createdAt: number;
}

export interface DirectMessage {
  id: string;
  senderId: string;
  senderUsername: string;
  senderName: string;
  receiverId: string;
  receiverUsername: string;
  productId: string | null;
  productTitle: string | null;
  text: string;
  isRead: boolean;
  createdAt: number;
}

export interface ProductQuestion {
  id: string;
  productId: string;
  productTitle: string;
  sellerId: string;
  buyerId: string;
  buyerName: string;
  question: string;
  answer: string | null;
  answeredAt: number | null;
  createdAt: number;
}

export interface ModerationReport {
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: 'product' | 'seller' | 'show' | 'user';
  targetId: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  adminNotes: string;
  createdAt: number;
}

export interface SuspiciousEvent {
  id: string;
  userId: string | null;
  username: string;
  eventType: string;
  severity: 'low' | 'medium' | 'high';
  details: string;
  createdAt: number;
}

export interface SellerReview {
  id: string;
  sellerId: string;
  buyerId: string;
  buyerName: string;
  orderId: string | null;
  rating: number;
  comment: string;
  createdAt: number;
}

export interface ShipmentRecord {
  id: string;
  orderId: string;
  provider: 'manual' | 'shiprocket';
  carrierName: string;
  shipmentId: string | null;
  trackingNumber: string;
  labelUrl: string | null;
  status: string;
  createdAt: number;
  updatedAt: number;
}

export interface PlatformSettings {
  platformFeeRate: number;
  flatShippingCents: number;
  announcement: string;
  maintenanceMode: boolean;
}

export interface PaymentIntent {
  id: string;
  userId: string;
  amountCents: number;
  shippingCents: number;
  status: 'pending' | 'confirmed' | 'failed';
  methodLabel: string;
  provider: 'wallet_test' | 'razorpay';
  providerOrderId?: string | null;
  providerPaymentId?: string | null;
  createdAt: number;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: 'order' | 'bid' | 'shipping' | 'follow' | 'message' | 'auction' | 'system';
  title: string;
  body: string;
  link: string;
  isRead: boolean;
  createdAt: number;
}
