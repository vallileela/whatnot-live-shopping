import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  BidRecord,
  ChatMessage,
  FeedComment,
  Listing,
  NotificationItem,
  Order,
  PaymentIntent,
  Product,
  Show,
  User,
} from './types.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'whatnot.db');
export const db = new DatabaseSync(DB_PATH);

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function hashSeedPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE,
    password_hash TEXT,
    display_name TEXT NOT NULL,
    avatar_color TEXT NOT NULL,
    bio TEXT NOT NULL DEFAULT '',
    balance_cents INTEGER NOT NULL DEFAULT 50000,
    role TEXT NOT NULL DEFAULT 'buyer',
    is_banned INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL DEFAULT 0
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
    video_url TEXT NOT NULL DEFAULT '',
    scheduled_at INTEGER NOT NULL,
    started_at INTEGER
  );

  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    seller_id TEXT NOT NULL,
    seller_name TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    image_url TEXT NOT NULL,
    video_url TEXT NOT NULL DEFAULT '',
    price_cents INTEGER NOT NULL,
    stock INTEGER NOT NULL DEFAULT 1,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS listings (
    id TEXT PRIMARY KEY,
    show_id TEXT NOT NULL,
    product_id TEXT,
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

  CREATE TABLE IF NOT EXISTS bids (
    id TEXT PRIMARY KEY,
    auction_id TEXT NOT NULL,
    show_id TEXT NOT NULL,
    listing_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    username TEXT NOT NULL,
    amount_cents INTEGER NOT NULL,
    created_at INTEGER NOT NULL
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
    tracking_number TEXT,
    payment_intent_id TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL DEFAULT 0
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

  CREATE TABLE IF NOT EXISTS follows (
    follower_id TEXT NOT NULL,
    seller_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (follower_id, seller_id)
  );

  CREATE TABLE IF NOT EXISTS feed_likes (
    user_id TEXT NOT NULL,
    target_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, target_id)
  );

  CREATE TABLE IF NOT EXISTS feed_comments (
    id TEXT PRIMARY KEY,
    target_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    username TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS wishlist (
    user_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, product_id)
  );

  CREATE TABLE IF NOT EXISTS cart_items (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    UNIQUE (user_id, product_id)
  );

  CREATE TABLE IF NOT EXISTS payment_intents (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    amount_cents INTEGER NOT NULL,
    shipping_cents INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    method_label TEXT NOT NULL DEFAULT 'Test Card •••• 4242',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    link TEXT NOT NULL DEFAULT '/',
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
`);

// Safe incremental migrations for existing databases
ensureColumn('users', 'email', 'TEXT');
ensureColumn('users', 'password_hash', 'TEXT');
ensureColumn('users', 'bio', "TEXT NOT NULL DEFAULT ''");
ensureColumn('users', 'is_banned', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('users', 'created_at', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('shows', 'video_url', "TEXT NOT NULL DEFAULT ''");
ensureColumn('listings', 'product_id', 'TEXT');
ensureColumn('orders', 'tracking_number', 'TEXT');
ensureColumn('orders', 'payment_intent_id', 'TEXT');
ensureColumn('orders', 'updated_at', 'INTEGER NOT NULL DEFAULT 0');

export function seedIfEmpty(): void {
  const now = Date.now();
  const defaultHash = hashSeedPassword('shopon1234');

  const countRow = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
  if (countRow.count === 0) {
    const insertUser = db.prepare(`
      INSERT INTO users (id, username, email, password_hash, display_name, avatar_color, bio, balance_cents, role, is_banned, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `);

    const seedUsers: Array<Omit<User, 'isBanned' | 'createdAt'> & { passwordHash: string }> = [
      {
        id: 'user-seller-1',
        username: 'cardvault_live',
        email: 'seller1@shopon.live',
        passwordHash: defaultHash,
        displayName: 'CardVault Live',
        avatarColor: '#ff245b',
        bio: 'Daily Pokemon & Sports slabs, $1 starts & verified hits.',
        balanceCents: 125000,
        role: 'seller',
      },
      {
        id: 'user-seller-2',
        username: 'kicks_plug_nyc',
        email: 'seller2@shopon.live',
        passwordHash: defaultHash,
        displayName: 'Kicks Plug NYC',
        avatarColor: '#8b5cf6',
        bio: 'Deadstock Jordans, Dunks & streetwear drops.',
        balanceCents: 89000,
        role: 'seller',
      },
      {
        id: 'user-buyer-1',
        username: 'collector_alex',
        email: 'buyer1@shopon.live',
        passwordHash: defaultHash,
        displayName: 'Alex Chen',
        avatarColor: '#3b82f6',
        bio: 'Slab & sneaker collector.',
        balanceCents: 100000,
        role: 'buyer',
      },
      {
        id: 'user-buyer-2',
        username: 'grail_hunter_maya',
        email: 'buyer2@shopon.live',
        passwordHash: defaultHash,
        displayName: 'Maya Patel',
        avatarColor: '#10b981',
        bio: 'Chasing 151 & Jordan 1 grails.',
        balanceCents: 150000,
        role: 'buyer',
      },
      {
        id: 'user-admin-1',
        username: 'shopon_admin',
        email: 'admin@shopon.live',
        passwordHash: defaultHash,
        displayName: 'SHOPON Trust & Ops',
        avatarColor: '#111216',
        bio: 'Platform operations & moderation.',
        balanceCents: 50000,
        role: 'admin',
      },
    ];

    for (const u of seedUsers) {
      insertUser.run(
        u.id,
        u.username,
        u.email,
        u.passwordHash,
        u.displayName,
        u.avatarColor,
        u.bio,
        u.balanceCents,
        u.role,
        now,
      );
    }

    const insertShow = db.prepare(`
      INSERT INTO shows (id, seller_id, seller_name, title, category, description, status, thumbnail_url, video_url, scheduled_at, started_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
      'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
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
      'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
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
      'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
      now + 3600_000,
      null,
    );

    const insertListing = db.prepare(`
      INSERT INTO listings (
        id, show_id, product_id, title, description, image_url, sale_type,
        starting_bid_cents, bid_increment_cents, price_cents, quantity,
        duration_seconds, sudden_death, status, sort_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedListings = [
      ['item-1', 'show-pokemon-breaks', 'prod-1', 'Charizard ex SAR #201 - PSA 10 Gem Mint', 'Freshly graded slab, clean corners, ships in bubble mailer with tracking.', 'https://images.unsplash.com/photo-1628968434441-d9c1c66dcde7?auto=format&fit=crop&w=600&q=80', 'auction', 100, 500, 0, 1, 15, 0, 'queued', 1],
      ['item-2', 'show-pokemon-breaks', 'prod-2', 'Japanese 151 Booster Box (Factory Sealed)', 'Shrink-wrapped booster box. Pulled live on stream or shipped sealed!', 'https://images.unsplash.com/photo-1607853202273-797f1c22a38e?auto=format&fit=crop&w=600&q=80', 'auction', 1000, 200, 0, 1, 20, 0, 'queued', 2],
      ['item-3', 'show-pokemon-breaks', 'prod-3', 'Ultra Pro Magnetic One-Touch 35pt (5-Pack)', 'Buy-It-Now add-on to bundle with your slab wins!', 'https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=600&q=80', 'bin', 0, 100, 1400, 12, 15, 0, 'queued', 3],
      ['item-4', 'show-sneaker-steals', 'prod-4', 'Jordan 1 Retro High OG "Chicago Lost & Found" Sz 10.5', 'Deadstock with OG box & receipt. Verified authentic.', 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=600&q=80', 'auction', 2500, 500, 0, 1, 15, 1, 'queued', 1],
      ['item-5', 'show-sneaker-steals', 'prod-5', 'Nike Dunk Low "Panda" Sz 9.5 - Buy It Now', 'Brand new in box, ships next business day.', 'https://images.unsplash.com/photo-1600185365926-3a2ce3cdb9eb?auto=format&fit=crop&w=600&q=80', 'bin', 0, 100, 11500, 4, 15, 0, 'queued', 2],
    ];
    for (const l of seedListings) {
      insertListing.run(...l);
    }

    const insertChat = db.prepare(`
      INSERT INTO chat_messages (id, show_id, user_id, username, role_badge, text, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertChat.run('msg-seed-1', 'show-pokemon-breaks', 'user-seller-1', 'cardvault_live', 'host', 'Welcome to SHOPON! Running the PSA 10 Charizard at $1 start in a moment!', now - 120_000);
    insertChat.run('msg-seed-2', 'show-pokemon-breaks', 'user-buyer-2', 'grail_hunter_maya', 'buyer', 'Hyped for the 151 box too!!', now - 60_000);
  } else {
    // Ensure existing seeded users have emails/passwords and admin user exists
    db.prepare("UPDATE users SET email = COALESCE(email, username || '@shopon.live'), password_hash = COALESCE(password_hash, ?)").run(defaultHash);
    const adminExists = db.prepare("SELECT id FROM users WHERE role = 'admin'").get();
    if (!adminExists) {
      db.prepare(`
        INSERT OR IGNORE INTO users (id, username, email, password_hash, display_name, avatar_color, bio, balance_cents, role, is_banned, created_at)
        VALUES ('user-admin-1', 'shopon_admin', 'admin@shopon.live', ?, 'SHOPON Trust & Ops', '#111216', 'Platform operations & moderation.', 50000, 'admin', 0, ?)
      `).run(defaultHash, now);
    }
    db.prepare("UPDATE shows SET video_url = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4' WHERE id = 'show-pokemon-breaks' AND video_url = ''").run();
    db.prepare("UPDATE shows SET video_url = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4' WHERE id = 'show-sneaker-steals' AND video_url = ''").run();
  }

  // Seed standalone shoppable products for catalog & vertical swipe reels if empty
  const prodCount = db.prepare('SELECT COUNT(*) AS count FROM products').get() as { count: number };
  if (prodCount.count === 0) {
    const insertProduct = db.prepare(`
      INSERT INTO products (id, seller_id, seller_name, title, description, category, image_url, video_url, price_cents, stock, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    const seedProducts = [
      ['prod-1', 'user-seller-1', 'cardvault_live', 'Charizard ex SAR #201 - PSA 10 Gem Mint', 'Graded PSA 10 Gem Mint slab. Ships insured in protective sleeve.', 'Trading Cards', 'https://images.unsplash.com/photo-1628968434441-d9c1c66dcde7?auto=format&fit=crop&w=800&q=80', 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4', 24500, 2, now - 500_000],
      ['prod-2', 'user-seller-1', 'cardvault_live', 'Japanese 151 Booster Box (Factory Sealed)', 'Authentic factory-sealed Scarlet & Violet 151 Japanese booster box.', 'Trading Cards', 'https://images.unsplash.com/photo-1607853202273-797f1c22a38e?auto=format&fit=crop&w=800&q=80', 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4', 8900, 6, now - 400_000],
      ['prod-3', 'user-seller-1', 'cardvault_live', 'Ultra Pro Magnetic One-Touch 35pt (5-Pack)', 'UV-protected magnetic card holders for graded-quality display.', 'Collectibles', 'https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=800&q=80', '', 1400, 12, now - 300_000],
      ['prod-4', 'user-seller-2', 'kicks_plug_nyc', 'Jordan 1 Retro High OG "Lost & Found" Sz 10.5', 'Deadstock OG all, authenticated via multi-point inspection.', 'Sneakers', 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80', 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4', 36000, 1, now - 200_000],
      ['prod-5', 'user-seller-2', 'kicks_plug_nyc', 'Nike Dunk Low "Panda" Sz 9.5', 'Brand new in box, next-day shipping from NYC.', 'Sneakers', 'https://images.unsplash.com/photo-1600185365926-3a2ce3cdb9eb?auto=format&fit=crop&w=800&q=80', 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4', 11500, 5, now - 100_000],
      ['prod-6', 'user-seller-1', 'cardvault_live', '1997 Vintage Single-Stitch Tour Tee (Large)', 'Sun-faded heavyweight cotton, authentic single-stitch hem.', 'Vintage', 'https://images.unsplash.com/photo-1523381210434-271e8be1f52b?auto=format&fit=crop&w=800&q=80', '', 6800, 3, now - 50_000],
    ];
    for (const p of seedProducts) {
      insertProduct.run(...p);
    }
  }
}

export function mapUserRow(row: Record<string, unknown>): User {
  return {
    id: String(row.id),
    username: String(row.username),
    email: String(row.email || `${row.username}@shopon.live`),
    displayName: String(row.display_name),
    avatarColor: String(row.avatar_color),
    bio: String(row.bio || ''),
    balanceCents: Number(row.balance_cents),
    role: row.role as User['role'],
    isBanned: Boolean(row.is_banned),
    createdAt: Number(row.created_at || 0),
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
    videoUrl: String(row.video_url || ''),
    scheduledAt: Number(row.scheduled_at),
    startedAt: row.started_at === null ? null : Number(row.started_at),
    viewerCount,
  };
}

export function mapProductRow(row: Record<string, unknown>): Product {
  return {
    id: String(row.id),
    sellerId: String(row.seller_id),
    sellerName: String(row.seller_name),
    title: String(row.title),
    description: String(row.description),
    category: String(row.category),
    imageUrl: String(row.image_url),
    videoUrl: String(row.video_url || ''),
    priceCents: Number(row.price_cents),
    stock: Number(row.stock),
    isActive: Boolean(row.is_active),
    createdAt: Number(row.created_at),
  };
}

export function mapListingRow(row: Record<string, unknown>): Listing {
  return {
    id: String(row.id),
    showId: String(row.show_id),
    productId: row.product_id ? String(row.product_id) : null,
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

export function mapBidRow(row: Record<string, unknown>): BidRecord {
  return {
    id: String(row.id),
    auctionId: String(row.auction_id),
    showId: String(row.show_id),
    listingId: String(row.listing_id),
    userId: String(row.user_id),
    username: String(row.username),
    amountCents: Number(row.amount_cents),
    createdAt: Number(row.created_at),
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
    trackingNumber: row.tracking_number ? String(row.tracking_number) : null,
    paymentIntentId: row.payment_intent_id ? String(row.payment_intent_id) : null,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at || row.created_at),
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

export function mapCommentRow(row: Record<string, unknown>): FeedComment {
  return {
    id: String(row.id),
    targetId: String(row.target_id),
    userId: String(row.user_id),
    username: String(row.username),
    text: String(row.text),
    createdAt: Number(row.created_at),
  };
}

export function mapPaymentIntentRow(row: Record<string, unknown>): PaymentIntent {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    amountCents: Number(row.amount_cents),
    shippingCents: Number(row.shipping_cents),
    status: row.status as PaymentIntent['status'],
    methodLabel: String(row.method_label),
    createdAt: Number(row.created_at),
  };
}

export function mapNotificationRow(row: Record<string, unknown>): NotificationItem {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    type: row.type as NotificationItem['type'],
    title: String(row.title),
    body: String(row.body),
    link: String(row.link),
    isRead: Boolean(row.is_read),
    createdAt: Number(row.created_at),
  };
}
