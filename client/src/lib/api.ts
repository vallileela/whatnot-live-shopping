import { Capacitor } from '@capacitor/core';
import {
  AdminStats,
  BidRecord,
  CartItem,
  DirectMessage,
  FeedComment,
  FeedItem,
  IntegrationsStatus,
  Listing,
  ModerationReport,
  NotificationItem,
  Order,
  OrderStatus,
  PaymentIntent,
  PlatformSettings,
  Product,
  ProductQuestion,
  ProductSpec,
  PublicAuctionState,
  SellerProfileResponse,
  SellerReview,
  ShipmentRecord,
  ShippingAddress,
  Show,
  ShowDetail,
  SuspiciousEvent,
  User,
  UserRole,
  VideoSessionToken,
} from '../types';

const TOKEN_STORAGE_KEY = 'shopon_auth_token';
const CUSTOM_API_KEY = 'shopon_api_base';

export function getApiBaseUrl(): string {
  const custom = localStorage.getItem(CUSTOM_API_KEY)?.trim();
  if (custom) return custom.replace(/\/$/, '');
  const envUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  if (envUrl) return envUrl.replace(/\/$/, '');
  if (Capacitor.isNativePlatform()) {
    return 'https://whatnot-live-backend.onrender.com';
  }
  return '';
}

export function setCustomApiBaseUrl(url: string): void {
  const trimmed = url.trim().replace(/\/$/, '');
  if (trimmed) localStorage.setItem(CUSTOM_API_KEY, trimmed);
  else localStorage.removeItem(CUSTOM_API_KEY);
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function resolveMediaUrl(url: string | undefined | null): string {
  if (!url) return '';
  if (url.startsWith('/uploads/') || url.startsWith('/media/')) {
    return `${getApiBaseUrl()}${url}`;
  }
  return url;
}

export function setStoredToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
  else localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const base = getApiBaseUrl();
  const res = await fetch(`${base}${url}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options?.headers || {}),
    },
    ...options,
  });
  const rawText = await res.text();
  let data: unknown = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Backend unavailable or request failed (${res.status}). Start the server or verify Backend Server Connection.`;
    throw new ApiError(errMsg, res.status);
  }
  if (rawText && data === null) {
    throw new ApiError(
      'Received non-JSON response from server. Make sure the SHOPON backend API is running on port 4000 or configured below.',
      502,
    );
  }
  return (data ?? {}) as T;
}

export const formatMoney = (cents: number): string => `$${(cents / 100).toFixed(2)}`;

export function computeClockOffsetMs(serverNow?: number): number {
  return typeof serverNow === 'number' && Number.isFinite(serverNow) ? serverNow - Date.now() : 0;
}

export function formatAuctionCountdown(
  endsAt: number,
  nowMs: number,
  clockOffsetMs = 0,
): { remainingMs: number; remainingSec: number; label: string } {
  const remainingMs = Math.max(0, endsAt - (nowMs + clockOffsetMs));
  const remainingSec = Math.ceil(remainingMs / 1000);
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  return {
    remainingMs,
    remainingSec,
    label: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
  };
}

export const api = {
  getUsers: () => request<User[]>('/api/auth/users'),
  getUser: (id: string) => request<User>(`/api/auth/users/${id}`),
  getMe: () => request<User>('/api/auth/me'),
  updateMe: (payload: {
    displayName?: string;
    bio?: string;
    storeName?: string;
    storeLocation?: string;
    shippingPolicy?: string;
  }) =>
    request<User>('/api/auth/me', { method: 'PATCH', body: JSON.stringify(payload) }),
  forgotPassword: (identifier: string) =>
    request<{ ok: boolean; message: string; sandboxResetCode?: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ identifier }),
    }),
  resetPassword: (identifier: string, code: string, newPassword: string) =>
    request<{ ok: boolean; message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ identifier, code, newPassword }),
    }),
  register: (payload: {
    username: string;
    email: string;
    password: string;
    displayName: string;
    role: UserRole;
  }) =>
    request<{ user: User; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (identifier: string, password: string) =>
    request<{ user: User; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    }),
  topUp: (userId: string, amountCents = 50000) =>
    request<User>(`/api/auth/users/${userId}/topup`, {
      method: 'POST',
      body: JSON.stringify({ amountCents }),
    }),

  // Vertical Feed & Social
  getFeed: (opts?: { category?: string; q?: string; live?: boolean }) => {
    const params = new URLSearchParams();
    if (opts?.category && opts.category !== 'All' && opts.category !== 'For You') {
      params.set('category', opts.category);
    }
    if (opts?.q) params.set('q', opts.q);
    if (opts?.live) params.set('live', 'true');
    const qs = params.toString();
    return request<FeedItem[]>(`/api/feed${qs ? `?${qs}` : ''}`);
  },
  toggleLike: (targetId: string) =>
    request<{ liked: boolean; likeCount: number }>(`/api/feed/${targetId}/like`, { method: 'POST' }),
  getComments: (targetId: string) => request<FeedComment[]>(`/api/feed/${targetId}/comments`),
  addComment: (targetId: string, text: string) =>
    request<FeedComment>(`/api/feed/${targetId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  toggleFollow: (sellerId: string) =>
    request<{ following: boolean; followerCount: number }>(`/api/sellers/${sellerId}/follow`, {
      method: 'POST',
    }),
  getSellerProfile: (sellerId: string) => request<SellerProfileResponse>(`/api/sellers/${sellerId}`),
  submitSellerReview: (sellerId: string, payload: { rating: number; comment: string; orderId?: string }) =>
    request<SellerReview>(`/api/sellers/${sellerId}/reviews`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getWishlist: () => request<Product[]>('/api/wishlist'),
  toggleWishlist: (productId: string) =>
    request<{ wishlisted: boolean }>(`/api/wishlist/${productId}`, { method: 'POST' }),
  getNotifications: () => request<NotificationItem[]>('/api/notifications'),
  readAllNotifications: () => request<{ ok: boolean }>('/api/notifications/read-all', { method: 'POST' }),

  // Products Catalog
  getProducts: (opts?: { category?: string; sellerId?: string; q?: string; includeDrafts?: boolean }) => {
    const params = new URLSearchParams();
    if (opts?.category) params.set('category', opts.category);
    if (opts?.sellerId) params.set('sellerId', opts.sellerId);
    if (opts?.q) params.set('q', opts.q);
    if (opts?.includeDrafts) params.set('includeDrafts', 'true');
    const qs = params.toString();
    return request<Product[]>(`/api/products${qs ? `?${qs}` : ''}`);
  },
  getProduct: (id: string) => request<Product>(`/api/products/${id}`),
  getProductQuestions: (productId: string) =>
    request<ProductQuestion[]>(`/api/products/${productId}/questions`),
  askProductQuestion: (productId: string, question: string) =>
    request<ProductQuestion>(`/api/products/${productId}/questions`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),
  getSellerQuestions: () => request<ProductQuestion[]>('/api/seller/questions'),
  answerProductQuestion: (questionId: string, answer: string) =>
    request<ProductQuestion>(`/api/questions/${questionId}/answer`, {
      method: 'PATCH',
      body: JSON.stringify({ answer }),
    }),
  createProduct: (payload: {
    title: string;
    description: string;
    category: string;
    imageUrl?: string;
    videoUrl?: string;
    mediaUrls?: string[];
    colors?: string[];
    sizes?: string[];
    specs?: ProductSpec[];
    status?: 'published' | 'draft';
    priceCents: number;
    stock: number;
  }) =>
    request<Product>('/api/products', { method: 'POST', body: JSON.stringify(payload) }),
  uploadMedia: (
    file: File,
    onProgress?: (percent: number) => void,
  ): Promise<{ url: string; kind: 'image' | 'video'; mimeType: string; sizeBytes: number; filename: string }> => {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append('file', file);

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${getApiBaseUrl()}/api/uploads`);
      const token = getStoredToken();
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && onProgress) {
          onProgress(Math.round((ev.loaded / ev.total) * 100));
        }
      };

      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(parsed);
          } else {
            reject(new Error(parsed.error || `Upload failed (${xhr.status})`));
          }
        } catch {
          reject(new Error(`Upload failed (${xhr.status})`));
        }
      };
      xhr.onerror = () => reject(new Error('Network error during upload'));
      xhr.send(formData);
    });
  },
  updateProduct: (id: string, payload: Partial<Product>) =>
    request<Product>(`/api/products/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteProduct: (id: string) =>
    request<{ ok: boolean }>(`/api/products/${id}`, { method: 'DELETE' }),

  // Shows
  getShows: (category?: string, q?: string) => {
    const params = new URLSearchParams();
    if (category && category !== 'All') params.set('category', category);
    if (q) params.set('q', q);
    const qs = params.toString();
    return request<Show[]>(`/api/shows${qs ? `?${qs}` : ''}`);
  },
  getShow: (id: string) => request<ShowDetail>(`/api/shows/${id}`),
  createShow: (payload: {
    title: string;
    category: string;
    description: string;
    thumbnailUrl?: string;
    videoUrl?: string;
    goLiveNow: boolean;
  }) =>
    request<Show>('/api/shows', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateShowStatus: (showId: string, status: 'live' | 'ended' | 'upcoming') =>
    request<Show>(`/api/shows/${showId}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    }),
  getVideoToken: (showId: string, mode: 'publish' | 'subscribe') =>
    request<VideoSessionToken>(`/api/shows/${showId}/video-token`, {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),
  addListing: (
    showId: string,
    payload: {
      productId?: string;
      title?: string;
      description?: string;
      imageUrl?: string;
      saleType: 'auction' | 'bin';
      startingBidCents?: number;
      bidIncrementCents?: number;
      priceCents?: number;
      quantity?: number;
      durationSeconds?: number;
      suddenDeath?: boolean;
    },
  ) =>
    request<Listing>(`/api/shows/${showId}/listings`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Integrations, Cart, Addresses & Checkout
  getIntegrations: () =>
    request<{ integrations: IntegrationsStatus; settings: PlatformSettings }>('/api/config/integrations'),
  createRazorpayOrder: () =>
    request<{ paymentIntentId: string; razorpayOrderId: string; keyId: string; amount: number; currency: string }>(
      '/api/payments/razorpay/order',
      { method: 'POST' },
    ),
  verifyRazorpayPayment: (payload: {
    paymentIntentId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
    shippingAddress?: string;
  }) =>
    request<{ confirmed: boolean; paymentIntentId: string; orders: Order[] }>('/api/payments/razorpay/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getAddresses: () => request<ShippingAddress[]>('/api/addresses'),
  createAddress: (payload: {
    label?: string;
    fullName: string;
    phone?: string;
    line1: string;
    city: string;
    state?: string;
    postalCode: string;
    country?: string;
    isDefault?: boolean;
  }) => request<ShippingAddress>('/api/addresses', { method: 'POST', body: JSON.stringify(payload) }),
  setDefaultAddress: (id: string) =>
    request<{ ok: boolean }>(`/api/addresses/${id}/default`, { method: 'PATCH' }),
  deleteAddress: (id: string) => request<{ ok: boolean }>(`/api/addresses/${id}`, { method: 'DELETE' }),
  getCart: () => request<CartItem[]>('/api/cart'),
  addToCart: (productId: string, quantity = 1, variant?: { selectedColor?: string; selectedSize?: string }) =>
    request<CartItem[]>('/api/cart', {
      method: 'POST',
      body: JSON.stringify({
        productId,
        quantity,
        selectedColor: variant?.selectedColor || '',
        selectedSize: variant?.selectedSize || '',
      }),
    }),
  updateCartItem: (itemId: string, quantity: number) =>
    request<CartItem[]>(`/api/cart/${itemId}`, { method: 'PATCH', body: JSON.stringify({ quantity }) }),
  removeCartItem: (itemId: string) =>
    request<CartItem[]>(`/api/cart/${itemId}`, { method: 'DELETE' }),
  createCheckoutIntent: (methodLabel: string) =>
    request<{ paymentIntent: PaymentIntent; items: CartItem[]; totalCents: number; mode: string }>(
      '/api/checkout/intent',
      { method: 'POST', body: JSON.stringify({ methodLabel }) },
    ),
  confirmCheckout: (
    paymentIntentId: string,
    simulateFailure = false,
    shipping?: { addressId?: string; shippingAddress?: string },
  ) =>
    request<{ confirmed: boolean; paymentIntentId: string; orders: Order[] }>('/api/checkout/confirm', {
      method: 'POST',
      body: JSON.stringify({
        paymentIntentId,
        simulateFailure,
        addressId: shipping?.addressId,
        shippingAddress: shipping?.shippingAddress,
      }),
    }),

  // Orders
  getOrders: (filter: { buyerId?: string; sellerId?: string }) => {
    const params = new URLSearchParams();
    if (filter.buyerId) params.set('buyerId', filter.buyerId);
    if (filter.sellerId) params.set('sellerId', filter.sellerId);
    return request<Order[]>(`/api/orders?${params.toString()}`);
  },
  updateOrderStatus: (orderId: string, status: OrderStatus, trackingNumber?: string) =>
    request<Order>(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, trackingNumber }),
    }),
  cancelOrder: (orderId: string, reason?: string) =>
    request<Order>(`/api/orders/${orderId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  createShipment: (
    orderId: string,
    payload: { provider: 'manual' | 'shiprocket'; carrierName?: string; trackingNumber?: string },
  ) =>
    request<ShipmentRecord>(`/api/orders/${orderId}/shipments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getOrderTracking: (orderId: string) =>
    request<{ order: Order; shipments: ShipmentRecord[]; liveTracking: unknown }>(`/api/orders/${orderId}/tracking`),

  // Direct Buyer-Seller Messaging & Safety Reports
  getDirectMessages: () =>
    request<{ messages: DirectMessage[]; unreadCount: number }>('/api/messages'),
  sendDirectMessage: (receiverId: string, text: string, productId?: string) =>
    request<DirectMessage>('/api/messages', {
      method: 'POST',
      body: JSON.stringify({ receiverId, text, productId }),
    }),
  markDirectMessagesRead: (peerId?: string) =>
    request<{ ok: boolean }>('/api/messages/read', {
      method: 'POST',
      body: JSON.stringify({ peerId }),
    }),
  createReport: (payload: { targetType: 'product' | 'seller' | 'show' | 'user'; targetId: string; reason: string }) =>
    request<ModerationReport>('/api/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Admin
  adminGetStats: () => request<AdminStats>('/api/admin/stats'),
  adminGetUsers: () => request<User[]>('/api/admin/users'),
  adminUpdateUser: (id: string, payload: { role?: UserRole; isBanned?: boolean; isVerified?: boolean }) =>
    request<User>(`/api/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  adminGetProducts: () => request<Product[]>('/api/admin/products'),
  adminDeleteProduct: (id: string) => request<{ ok: boolean }>(`/api/admin/products/${id}`, { method: 'DELETE' }),
  adminGetShows: () => request<Show[]>('/api/admin/shows'),
  adminEndShow: (id: string) => request<Show>(`/api/admin/shows/${id}/end`, { method: 'POST' }),
  adminGetOrders: () => request<Order[]>('/api/admin/orders'),
  adminGetAuctions: () =>
    request<{ active: PublicAuctionState[]; recentBids: BidRecord[] }>('/api/admin/auctions'),
  adminGetReports: () => request<ModerationReport[]>('/api/admin/reports'),
  adminResolveReport: (id: string, status: 'open' | 'resolved' | 'dismissed', adminNotes?: string) =>
    request<ModerationReport>(`/api/admin/reports/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, adminNotes }),
    }),
  adminGetSuspicious: () => request<SuspiciousEvent[]>('/api/admin/suspicious'),
  adminGetPayments: () => request<PaymentIntent[]>('/api/admin/payments'),
  adminGetShipments: () => request<ShipmentRecord[]>('/api/admin/shipments'),
  adminGetSettings: () => request<PlatformSettings>('/api/admin/settings'),
  adminUpdateSettings: (payload: Partial<PlatformSettings>) =>
    request<PlatformSettings>('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};
