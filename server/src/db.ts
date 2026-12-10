import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import {
  ChatMessage,
  Listing,
  Order,
  Show,
  User,
} from './types.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'whatnot.db');
export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    avatar_color TEXT NOT NULL,
    balance_cents INTEGER NOT NULL DEFAULT 50000,
    role TEXT NOT NULL DEFAULT 'buyer'
  );

  CREATE TABLE IF NOT EXISTS shows (
    id TEXT PRIMARY KEY,
    seller_id TEXT NOT NULL,
    seller_name TEXT NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'upcoming',
    thumbnail_url TEXT NOT NULL,
    scheduled_at INTEGER NOT NULL,
    started_at INTEGER
  );

  CREATE TABLE IF NOT EXISTS listings (
    id TEXT PRIMARY KEY,
    show_id TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    image_url TEXT NOT NULL,
    sale_type TEXT NOT NULL,
    starting_bid_cents INTEGER NOT NULL DEFAULT 100,
    bid_increment_cents INTEGER NOT NULL DEFAULT 100,
    price_cents INTEGER NOT NULL DEFAULT 0,
    quantity INTEGER NOT NULL DEFAULT 1,
    duration_seconds INTEGER NOT NULL DEFAULT 15,
    sudden_death INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'queued',
    sort_order INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (show_id) REFERENCES shows(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    show_id TEXT NOT NULL,
    show_title TEXT NOT NULL,
    listing_id TEXT NOT NULL,
    listing_title TEXT NOT NULL,
    buyer_id TEXT NOT NULL,
    buyer_name TEXT NOT NULL,
    seller_id TEXT NOT NULL,
    seller_name TEXT NOT NULL,
    sale_type TEXT NOT NULL,
    amount_cents INTEGER NOT NULL,
    shipping_cents INTEGER NOT NULL,
    platform_fee_cents INTEGER NOT NULL,
    seller_payout_cents INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'paid',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    show_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    username TEXT NOT NULL,
    role_badge TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
`);

export function seedIfEmpty(): void {
  const countRow = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
  if (countRow.count > 0) return;

  const insertUser = db.prepare(`
    INSERT INTO users (id, username, display_name, avatar_color, balance_cents, role)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const users: User[] = [
    {
      id: 'user-seller-1',
      username: 'cardvault_live',
      displayName: 'CardVault Live',
      avatarColor: '#f59e0b',
      balanceCents: 125000,
      role: 'seller',
    },
    {
      id: 'user-seller-2',
      username: 'kicks_plug_nyc',
      displayName: 'Kicks Plug NYC',
      avatarColor: '#ec4899',
      balanceCents: 89000,
      role: 'seller',
    },
    {
      id: 'user-buyer-1',
      username: 'collector_alex',
      displayName: 'Alex Chen',
      avatarColor: '#3b82f6',
      balanceCents: 100000,
      role: 'buyer',
    },
    {
      id: 'user-buyer-2',
      username: 'grail_hunter_maya',
      displayName: 'Maya Patel',
      avatarColor: '#10b981',
      balanceCents: 150000,
      role: 'buyer',
    },
  ];

  for (const u of users) {
    insertUser.run(u.id, u.username, u.displayName, u.avatarColor, u.balanceCents, u.role);
  }

  const now = Date.now();
  const insertShow = db.prepare(`
    INSERT INTO shows (id, seller_id, seller_name, title, category, description, status, thumbnail_url, scheduled_at, started_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertShow.run(
    'show-pokemon-breaks',
    'user-seller-1',
    'cardvault_live',
    '$1 Start Vintage & PSA 10 Slabs Night!',
    'Trading Cards',
    'Ripping Japanese 151 & auctioning graded slabs all night. Fast shipping, $1 starts!',
    'live',
    'https://images.unsplash.com/photo-1613771404784-3a5686aa2be3?auto=format&fit=crop&w=900&q=80',
    now - 1800_000,
    now - 1800_000,
  );

  insertShow.run(
    'show-sneaker-steals',
    'user-seller-2',
    'kicks_plug_nyc',
    'Deadstock Jordans & Dunks - Sudden Death Auctions',
    'Sneakers',
    'Size 9-12 heat starting at $25. 15s sudden death timers—be ready!',
    'live',
    'https://images.unsplash.com/photo-1552346154-21d32810aba3?auto=format&fit=crop&w=900&q=80',
    now - 900_000,
    now - 900_000,
  );

  insertShow.run(
    'show-vintage-tees',
    'user-seller-1',
    'cardvault_live',
    '90s Single Stitch Band & Anime Tees',
    'Vintage',
    'Curated 90s thrift finds, all authenticated single stitch.',
    'upcoming',
    'https://images.unsplash.com/photo-1523381210434-271e8be1f52b?auto=format&fit=crop&w=900&q=80',
    now + 3600_000,
    null,
  );

  const insertListing = db.prepare(`
    INSERT INTO listings (
      id, show_id, title, description, image_url, sale_type,
      starting_bid_cents, bid_increment_cents, price_cents, quantity,
      duration_seconds, sudden_death, status, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const listings: Array<Omit<Listing, 'suddenDeath'> & { suddenDeath: number }> = [
    {
      id: 'item-1',
      showId: 'show-pokemon-breaks',
      title: 'Charizard ex SAR #201 - PSA 10 Gem Mint',
      description: 'Freshly graded slab, clean corners, ships in bubble mailer with tracking.',
      imageUrl: 'https://images.unsplash.com/photo-1628968434441-d9c1c66dcde7?auto=format&fit=crop&w=600&q=80',
      saleType: 'auction',
      startingBidCents: 100,
      bidIncrementCents: 500,
      priceCents: 0,
      quantity: 1,
      durationSeconds: 15,
      suddenDeath: 0,
      status: 'queued',
      sortOrder: 1,
    },
    {
      id: 'item-2',
      showId: 'show-pokemon-breaks',
      title: 'Japanese 151 Booster Box (Factory Sealed)',
      description: 'Shrink-wrapped booster box. Pulled live on stream or shipped sealed!',
      imageUrl: 'https://images.unsplash.com/photo-1607853202273-797f1c22a38e?auto=format&fit=crop&w=600&q=80',
      saleType: 'auction',
      startingBidCents: 1000,
      bidIncrementCents: 200,
      priceCents: 0,
      quantity: 1,
      durationSeconds: 20,
      suddenDeath: 0,
      status: 'queued',
      sortOrder: 2,
    },
    {
      id: 'item-3',
      showId: 'show-pokemon-breaks',
      title: 'Ultra Pro Magnetic One-Touch 35pt (5-Pack)',
      description: 'Buy-It-Now add-on to bundle with your slab wins!',
      imageUrl: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=600&q=80',
      saleType: 'bin',
      startingBidCents: 0,
      bidIncrementCents: 100,
      priceCents: 1400,
      quantity: 12,
      durationSeconds: 15,
      suddenDeath: 0,
      status: 'queued',
      sortOrder: 3,
    },
    {
      id: 'item-4',
      showId: 'show-sneaker-steals',
      title: 'Jordan 1 Retro High OG "Chicago Lost & Found" Sz 10.5',
      description: 'Deadstock with OG box & receipt. Verified authentic.',
      imageUrl: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=600&q=80',
      saleType: 'auction',
      startingBidCents: 2500,
      bidIncrementCents: 500,
      priceCents: 0,
      quantity: 1,
      durationSeconds: 15,
      suddenDeath: 1,
      status: 'queued',
      sortOrder: 1,
    },
    {
      id: 'item-5',
      showId: 'show-sneaker-steals',
      title: 'Nike Dunk Low "Panda" Sz 9.5 - Buy It Now',
      description: 'Brand new in box, ships next business day.',
      imageUrl: 'https://images.unsplash.com/photo-1600185365926-3a2ce3cdb9eb?auto=format&fit=crop&w=600&q=80',
      saleType: 'bin',
      startingBidCents: 0,
      bidIncrementCents: 100,
      priceCents: 11500,
      quantity: 4,
      durationSeconds: 15,
      suddenDeath: 0,
      status: 'queued',
      sortOrder: 2,
    },
  ];

  for (const item of listings) {
    insertListing.run(
      item.id,
      item.showId,
      item.title,
      item.description,
      item.imageUrl,
      item.saleType,
      item.startingBidCents,
      item.bidIncrementCents,
      item.priceCents,
      item.quantity,
      item.durationSeconds,
      item.suddenDeath,
      item.status,
      item.sortOrder,
    );
  }

  const insertChat = db.prepare(`
    INSERT INTO chat_messages (id, show_id, user_id, username, role_badge, text, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertChat.run(
    'msg-seed-1',
    'show-pokemon-breaks',
    'user-seller-1',
    'cardvault_live',
    'host',
    'Welcome in everyone! Bookmark the stream—running the PSA 10 Charizard at $1 start in a moment!',
    now - 120_000,
  );
  insertChat.run(
    'msg-seed-2',
    'show-pokemon-breaks',
    'user-buyer-2',
    'grail_hunter_maya',
    'buyer',
    'Hyped for the 151 box too!!',
    now - 60_000,
  );
}

export function mapUserRow(row: Record<string, unknown>): User {
  return {
    id: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name),
    avatarColor: String(row.avatar_color),
    balanceCents: Number(row.balance_cents),
    role: row.role as User['role'],
  };
}

export function mapShowRow(row: Record<string, unknown>, viewerCount = 0): Show {
  return {
    id: String(row.id),
    sellerId: String(row.seller_id),
    sellerName: String(row.seller_name),
    title: String(row.title),
    category: String(row.category),
    description: String(row.description),
    status: row.status as Show['status'],
    thumbnailUrl: String(row.thumbnail_url),
    scheduledAt: Number(row.scheduled_at),
    startedAt: row.started_at === null ? null : Number(row.started_at),
    viewerCount,
  };
}

export function mapListingRow(row: Record<string, unknown>): Listing {
  return {
    id: String(row.id),
    showId: String(row.show_id),
    title: String(row.title),
    description: String(row.description),
    imageUrl: String(row.image_url),
    saleType: row.sale_type as Listing['saleType'],
    startingBidCents: Number(row.starting_bid_cents),
    bidIncrementCents: Number(row.bid_increment_cents),
    priceCents: Number(row.price_cents),
    quantity: Number(row.quantity),
    durationSeconds: Number(row.duration_seconds),
    suddenDeath: Boolean(row.sudden_death),
    status: row.status as Listing['status'],
    sortOrder: Number(row.sort_order),
  };
}

export function mapOrderRow(row: Record<string, unknown>): Order {
  return {
    id: String(row.id),
    showId: String(row.show_id),
    showTitle: String(row.show_title),
    listingId: String(row.listing_id),
    listingTitle: String(row.listing_title),
    buyerId: String(row.buyer_id),
    buyerName: String(row.buyer_name),
    sellerId: String(row.seller_id),
    sellerName: String(row.seller_name),
    saleType: row.sale_type as Order['saleType'],
    amountCents: Number(row.amount_cents),
    shippingCents: Number(row.shipping_cents),
    platformFeeCents: Number(row.platform_fee_cents),
    sellerPayoutCents: Number(row.seller_payout_cents),
    status: row.status as Order['status'],
    createdAt: Number(row.created_at),
  };
}

export function mapChatRow(row: Record<string, unknown>): ChatMessage {
  return {
    id: String(row.id),
    showId: String(row.show_id),
    userId: String(row.user_id),
    username: String(row.username),
    roleBadge: row.role_badge as ChatMessage['roleBadge'],
    text: String(row.text),
    createdAt: Number(row.created_at),
  };
}
