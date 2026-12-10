import { Listing, Order, Show, ShowDetail, User, UserRole } from '../types';
const API_BASE_URL = 'https://whatnot-live-backend.onrender.com';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${url}`, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const formatMoney = (cents: number): string => `$${(cents / 100).toFixed(2)}`;

export const api = {
  getUsers: () => request<User[]>('/api/auth/users'),
  getUser: (id: string) => request<User>(`/api/auth/users/${id}`),
  login: (username: string, displayName: string, role: UserRole) =>
    request<User>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, displayName, role }),
    }),
  topUp: (userId: string, amountCents = 50000) =>
    request<User>(`/api/auth/users/${userId}/topup`, {
      method: 'POST',
      body: JSON.stringify({ amountCents }),
    }),

  getShows: (category?: string, q?: string) => {
    const params = new URLSearchParams();
    if (category && category !== 'All') params.set('category', category);
    if (q) params.set('q', q);
    const qs = params.toString();
    return request<Show[]>(`/api/shows${qs ? `?${qs}` : ''}`);
  },
  getShow: (id: string) => request<ShowDetail>(`/api/shows/${id}`),
  createShow: (payload: {
    sellerId: string;
    title: string;
    category: string;
    description: string;
    thumbnailUrl?: string;
    goLiveNow: boolean;
  }) =>
    request<Show>('/api/shows', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateShowStatus: (showId: string, userId: string, status: 'live' | 'ended' | 'upcoming') =>
    request<Show>(`/api/shows/${showId}/status`, {
      method: 'POST',
      body: JSON.stringify({ userId, status }),
    }),
  addListing: (
    showId: string,
    payload: {
      userId: string;
      title: string;
      description: string;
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

  getOrders: (filter: { buyerId?: string; sellerId?: string }) => {
    const params = new URLSearchParams();
    if (filter.buyerId) params.set('buyerId', filter.buyerId);
    if (filter.sellerId) params.set('sellerId', filter.sellerId);
    return request<Order[]>(`/api/orders?${params.toString()}`);
  },
  shipOrder: (orderId: string, sellerId: string) =>
    request<Order>(`/api/orders/${orderId}/ship`, {
      method: 'POST',
      body: JSON.stringify({ sellerId }),
    }),
};
