import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  BidRecord,
  ChatMessage,
  DirectMessage,
  FeedComment,
  Listing,
  ModerationReport,
  NotificationItem,
  Order,
  PaymentIntent,
  PlatformSettings,
  Product,
  ProductQuestion,
  ProductSpec,
  SellerReview,
  ShipmentRecord,
  ShippingAddress,
  Show,
  SuspiciousEvent,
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

  CREATE TABLE IF NOT EXISTS addresses (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT 'Home',
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    line1 TEXT NOT NULL,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    postal_code TEXT NOT NULL,
    country TEXT NOT NULL DEFAULT 'US',
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS direct_messages (
    id TEXT PRIMARY KEY,
    sender_id TEXT NOT NULL,
    receiver_id TEXT NOT NULL,
    product_id TEXT,
    text TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS product_questions (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL,
    seller_id TEXT NOT NULL,
    buyer_id TEXT NOT NULL,
    buyer_name TEXT NOT NULL,
    question TEXT NOT NULL,
    answer TEXT,
    answered_at INTEGER,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    reporter_id TEXT NOT NULL,
    reporter_name TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    admin_notes TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS suspicious_events (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    username TEXT NOT NULL DEFAULT 'anonymous',
    event_type TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'low',
    details TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS seller_reviews (
    id TEXT PRIMARY KEY,
    seller_id TEXT NOT NULL,
    buyer_id TEXT NOT NULL,
    buyer_name TEXT NOT NULL,
    order_id TEXT,
    rating INTEGER NOT NULL,
    comment TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS shipments (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    provider TEXT NOT NULL DEFAULT 'manual',
    carrier_name TEXT NOT NULL DEFAULT '',
    shipment_id TEXT,
    tracking_number TEXT NOT NULL DEFAULT '',
    label_url TEXT,
    status TEXT NOT NULL DEFAULT 'created',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS platform_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

// Safe incremental migrations for existing databases
ensureColumn('users', 'email', 'TEXT');
ensureColumn('users', 'password_hash', 'TEXT');
ensureColumn('users', 'bio', "TEXT NOT NULL DEFAULT ''");
ensureColumn('users', 'store_name', "TEXT NOT NULL DEFAULT ''");
ensureColumn('users', 'store_location', "TEXT NOT NULL DEFAULT ''");
ensureColumn('users', 'shipping_policy', "TEXT NOT NULL DEFAULT 'Ships within 1-2 business days via tracked courier.'");
ensureColumn('users', 'is_verified', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('users', 'reset_code', 'TEXT');
ensureColumn('users', 'reset_expires_at', 'INTEGER');
ensureColumn('users', 'is_banned', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('users', 'created_at', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('payment_intents', 'provider', "TEXT NOT NULL DEFAULT 'wallet_test'");
ensureColumn('payment_intents', 'provider_order_id', 'TEXT');
ensureColumn('payment_intents', 'provider_payment_id', 'TEXT');
ensureColumn('shows', 'video_url', "TEXT NOT NULL DEFAULT ''");
ensureColumn('products', 'media_urls', "TEXT NOT NULL DEFAULT '[]'");
ensureColumn('products', 'colors', "TEXT NOT NULL DEFAULT '[]'");
ensureColumn('products', 'sizes', "TEXT NOT NULL DEFAULT '[]'");
ensureColumn('products', 'specs', "TEXT NOT NULL DEFAULT '[]'");
ensureColumn('products', 'status', "TEXT NOT NULL DEFAULT 'published'");
ensureColumn('listings', 'product_id', 'TEXT');
ensureColumn('cart_items', 'selected_color', "TEXT NOT NULL DEFAULT ''");
ensureColumn('cart_items', 'selected_size', "TEXT NOT NULL DEFAULT ''");
ensureColumn('orders', 'tracking_number', 'TEXT');
ensureColumn('orders', 'payment_intent_id', 'TEXT');
ensureColumn('orders', 'shipping_address', "TEXT NOT NULL DEFAULT ''");
ensureColumn('orders', 'selected_variant', "TEXT NOT NULL DEFAULT ''");
ensureColumn('orders', 'refund_reason', 'TEXT');
ensureColumn('orders', 'updated_at', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('chat_messages', 'is_question', 'INTEGER NOT NULL DEFAULT 0');

export function seedIfEmpty(): void {
  const now = Date.now();
  const defaultHash = hashSeedPassword('shopon1234');

  const countRow = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
  if (countRow.count === 0) {
    const insertUser = db.prepare(`
      INSERT INTO users (id, username, email, password_hash, display_name, avatar_color, bio, balance_cents, role, is_banned, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `);

    const seedUsers: Array<
      Omit<User, 'isBanned' | 'createdAt' | 'storeName' | 'storeLocation' | 'shippingPolicy' | 'isVerified'> & {
        passwordHash: string;
      }
    > = [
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
      '/media/show-pokemon-breaks.mp4',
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
      '/media/show-sneaker-steals.mp4',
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
      '/media/show-vintage-tees.mp4',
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
    db.prepare("UPDATE users SET email = COALESCE(email, username || '@shopon.live'), password_hash = COALESCE(password_hash, ?)").run(defaultHash);
    const legacySeedEmails: Array<[string, string, string]> = [
      ['user-seller-1', 'cardvault_live@shopon.live', 'seller1@shopon.live'],
      ['user-seller-2', 'kicks_plug_nyc@shopon.live', 'seller2@shopon.live'],
      ['user-buyer-1', 'collector_alex@shopon.live', 'buyer1@shopon.live'],
      ['user-buyer-2', 'grail_hunter_maya@shopon.live', 'buyer2@shopon.live'],
    ];
    for (const [uid, oldEmail, newEmail] of legacySeedEmails) {
      db.prepare('UPDATE users SET email = ? WHERE id = ? AND email = ?').run(newEmail, uid, oldEmail);
    }
    const adminExists = db.prepare("SELECT id FROM users WHERE role = 'admin'").get();
    if (!adminExists) {
      db.prepare(`
        INSERT OR IGNORE INTO users (id, username, email, password_hash, display_name, avatar_color, bio, balance_cents, role, is_banned, created_at)
        VALUES ('user-admin-1', 'shopon_admin', 'admin@shopon.live', ?, 'SHOPON Trust & Ops', '#111216', 'Platform operations & moderation.', 50000, 'admin', 0, ?)
      `).run(defaultHash, now);
    }
  }

  // Ensure live Electronics & Gaming shows exist
  db.prepare(`
    INSERT OR IGNORE INTO shows (id, seller_id, seller_name, title, category, description, status, thumbnail_url, video_url, scheduled_at, started_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'show-tech-watches',
    'user-seller-2',
    'kicks_plug_nyc',
    'Smartwatches, Headphones & Mechanical Timepieces',
    'Electronics',
    'Unboxing sealed audio gear, luxury watches & gaming accessories live!',
    'live',
    'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80',
    '/media/show-tech-watches.mp4',
    now - 600_000,
    now - 600_000,
  );

  db.prepare(`
    INSERT OR IGNORE INTO shows (id, seller_id, seller_name, title, category, description, status, thumbnail_url, video_url, scheduled_at, started_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'show-gaming-setup',
    'user-seller-1',
    'cardvault_live',
    'Pro Gaming Peripherals, Custom Keyboards & Consoles',
    'Gaming',
    'Sound-testing custom keyboards, wireless controllers & desk gear live!',
    'live',
    'https://images.unsplash.com/photo-1593305841991-05c297ba4575?auto=format&fit=crop&w=900&q=80',
    '/media/show-gaming-setup.mp4',
    now - 450_000,
    now - 450_000,
  );

  // Seed diverse multi-category products (24 products across 8 categories with bespoke demo MP4s)
  const insertProduct = db.prepare(`
    INSERT OR IGNORE INTO products (id, seller_id, seller_name, title, description, category, image_url, video_url, media_urls, price_cents, stock, is_active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  const seedProducts: Array<[string, string, string, string, string, string, string, string, string, number, number, number]> = [
    ['prod-1', 'user-seller-1', 'cardvault_live', 'Charizard ex SAR #201 - PSA 10 Gem Mint', 'Graded PSA 10 Gem Mint slab. Ships insured in protective sleeve.', 'Trading Cards', 'https://images.unsplash.com/photo-1628968434441-d9c1c66dcde7?auto=format&fit=crop&w=800&q=80', '/media/prod-1.mp4', '["https://images.unsplash.com/photo-1613771404784-3a5686aa2be3?auto=format&fit=crop&w=800&q=80"]', 24500, 2, now - 500_000],
    ['prod-2', 'user-seller-1', 'cardvault_live', 'Japanese 151 Booster Box (Factory Sealed)', 'Authentic factory-sealed Scarlet & Violet 151 Japanese booster box.', 'Trading Cards', 'https://images.unsplash.com/photo-1607853202273-797f1c22a38e?auto=format&fit=crop&w=800&q=80', '/media/prod-2.mp4', '[]', 8900, 6, now - 450_000],
    ['prod-3', 'user-seller-1', 'cardvault_live', 'Ultra Pro Magnetic One-Touch 35pt (5-Pack)', 'UV-protected magnetic card holders for graded-quality display.', 'Collectibles', 'https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=800&q=80', '/media/prod-3.mp4', '[]', 1400, 12, now - 400_000],
    ['prod-4', 'user-seller-2', 'kicks_plug_nyc', 'Jordan 1 Retro High OG "Lost & Found" Sz 10.5', 'Deadstock OG all, authenticated via multi-point inspection.', 'Sneakers', 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80', '/media/prod-4.mp4', '["https://images.unsplash.com/photo-1552346154-21d32810aba3?auto=format&fit=crop&w=800&q=80"]', 36000, 1, now - 350_000],
    ['prod-5', 'user-seller-2', 'kicks_plug_nyc', 'Nike Dunk Low "Panda" Sz 9.5', 'Brand new in box, next-day shipping from NYC.', 'Sneakers', 'https://images.unsplash.com/photo-1600185365926-3a2ce3cdb9eb?auto=format&fit=crop&w=800&q=80', '/media/prod-5.mp4', '[]', 11500, 5, now - 300_000],
    ['prod-6', 'user-seller-1', 'cardvault_live', '1997 Vintage Single-Stitch Tour Tee (Large)', 'Sun-faded heavyweight cotton, authentic single-stitch hem.', 'Vintage', 'https://images.unsplash.com/photo-1523381210434-271e8be1f52b?auto=format&fit=crop&w=800&q=80', '/media/prod-6.mp4', '[]', 6800, 3, now - 250_000],
    ['prod-7', 'user-seller-2', 'kicks_plug_nyc', 'Sony WH-1000XM5 Wireless ANC Headphones', 'Studio-grade noise cancellation, sealed box with warranty.', 'Electronics', 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80', '/media/prod-7.mp4', '["https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=800&q=80"]', 29900, 7, now - 220_000],
    ['prod-8', 'user-seller-2', 'kicks_plug_nyc', 'Chronograph Minimalist Steel Watch 40mm', 'Sapphire crystal, Japanese quartz movement, 5ATM water resistant.', 'Watches', 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80', '/media/prod-8.mp4', '["https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=800&q=80"]', 18500, 4, now - 200_000],
    ['prod-9', 'user-seller-1', 'cardvault_live', 'Mechanical RGB 75% Gaming Keyboard', 'Hot-swappable tactile switches, aluminum frame, USB-C coiled cable.', 'Gaming', 'https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&w=800&q=80', '/media/prod-9.mp4', '[]', 12900, 9, now - 180_000],
    ['prod-10', 'user-seller-2', 'kicks_plug_nyc', 'Oversized Heavyweight Streetwear Hoodie', '480gsm French terry cotton, boxy dropped-shoulder fit.', 'Fashion', 'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=800&q=80', '/media/prod-10.mp4', '[]', 7900, 10, now - 160_000],
    ['prod-11', 'user-seller-1', 'cardvault_live', 'Retro Polaroid Instant Film Camera (Mint)', 'Tested & working vintage instant camera with fresh film pack.', 'Electronics', 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&w=800&q=80', '/media/prod-11.mp4', '[]', 14500, 3, now - 140_000],
    ['prod-12', 'user-seller-2', 'kicks_plug_nyc', 'Titanium Smartwatch Ultra GPS 49mm', 'AMOLED always-on display, dual-frequency GPS, sport band included.', 'Watches', 'https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=800&q=80', '/media/prod-12.mp4', '[]', 42000, 5, now - 120_000],
    ['prod-13', 'user-seller-1', 'cardvault_live', 'Limited Edition Vinyl Art Toy Figure (6-Inch)', 'Numbered designer collectible figure in sealed display box.', 'Collectibles', 'https://images.unsplash.com/photo-1566576912321-d58ddd7a6088?auto=format&fit=crop&w=800&q=80', '/media/prod-13.mp4', '[]', 9500, 6, now - 100_000],
    ['prod-14', 'user-seller-2', 'kicks_plug_nyc', 'Polarized Aviator Metal Sunglasses', 'UV400 polarized lenses, spring hinges, leather travel case included.', 'Fashion', 'https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&w=800&q=80', '/media/prod-14.mp4', '[]', 5400, 14, now - 80_000],
    ['prod-15', 'user-seller-1', 'cardvault_live', 'Wireless Pro Gaming Controller + Charging Dock', 'Hall-effect thumbsticks, 1000Hz polling, customizable rear paddles.', 'Gaming', 'https://images.unsplash.com/photo-1592840496694-26d035b52b48?auto=format&fit=crop&w=800&q=80', '/media/prod-15.mp4', '[]', 8400, 8, now - 60_000],
    ['prod-16', 'user-seller-2', 'kicks_plug_nyc', 'Air Jordan 4 Retro "Military Black" Sz 10', 'Brand new deadstock pair with original box & verification tag.', 'Sneakers', 'https://images.unsplash.com/photo-1584735935682-2f2b69dff9d2?auto=format&fit=crop&w=800&q=80', '/media/prod-16.mp4', '[]', 31000, 3, now - 55_000],
    ['prod-17', 'user-seller-1', 'cardvault_live', 'Umbreon VMAX Alt Art #215 - CGC 10 Pristine', 'Evolving Skies grail slab in UV-protected sleeve.', 'Trading Cards', 'https://images.unsplash.com/photo-1613771404784-3a5686aa2be3?auto=format&fit=crop&w=800&q=80', '/media/prod-17.mp4', '[]', 69000, 1, now - 50_000],
    ['prod-18', 'user-seller-2', 'kicks_plug_nyc', 'Marshall Emberton II Bluetooth Speaker', '30+ hours playtime, 360-degree true stereophonic sound, IP67.', 'Electronics', 'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=800&q=80', '/media/prod-18.mp4', '[]', 14900, 6, now - 45_000],
    ['prod-19', 'user-seller-1', 'cardvault_live', 'Vintage 1994 Chicago Championship Snapback', 'Unworn 90s deadstock wool cap with green undervisor.', 'Vintage', 'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?auto=format&fit=crop&w=800&q=80', '/media/prod-19.mp4', '[]', 5800, 4, now - 40_000],
    ['prod-20', 'user-seller-2', 'kicks_plug_nyc', 'Diver Automatic Ceramic Bezel Watch 42mm', '200m water resistance, luminous dial, stainless bracelet.', 'Watches', 'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=800&q=80', '/media/prod-20.mp4', '[]', 26500, 3, now - 35_000],
    ['prod-21', 'user-seller-1', 'cardvault_live', 'Studio Condenser USB Podcast Microphone Kit', 'Cardioid studio capsule with boom arm & pop filter.', 'Electronics', 'https://images.unsplash.com/photo-1590602847861-f357a9332bbc?auto=format&fit=crop&w=800&q=80', '/media/prod-21.mp4', '[]', 11900, 7, now - 30_000],
    ['prod-22', 'user-seller-1', 'cardvault_live', 'Custom Artisan PBT Keycap & Aviator Cable Set', 'Thick doubleshot PBT keycaps with custom CNC aviator cable.', 'Gaming', 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=800&q=80', '/media/prod-22.mp4', '[]', 6400, 11, now - 25_000],
    ['prod-23', 'user-seller-2', 'kicks_plug_nyc', 'Y2K Distressed Selvedge Baggy Denim', 'Heavyweight stonewashed raw denim with vintage whisker fade.', 'Fashion', 'https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=800&q=80', '/media/prod-23.mp4', '[]', 9200, 8, now - 20_000],
    ['prod-24', 'user-seller-1', 'cardvault_live', 'Die-Cast 1:18 Collector Supercar Model (Boxed)', 'Opening gullwing doors, detailed engine bay & acrylic display base.', 'Collectibles', 'https://images.unsplash.com/photo-1581235720704-06d3acfcb36f?auto=format&fit=crop&w=800&q=80', '/media/prod-24.mp4', '[]', 13500, 5, now - 15_000],
  ];
  for (const p of seedProducts) {
    insertProduct.run(...p);
  }

  // Upgrade any seeded show/product rows from generic /media/demo-* or legacy external URLs to bespoke per-item videos
  for (const showId of ['show-pokemon-breaks', 'show-sneaker-steals', 'show-vintage-tees', 'show-tech-watches', 'show-gaming-setup']) {
    db.prepare(
      "UPDATE shows SET video_url = ? WHERE id = ? AND (video_url = '' OR video_url LIKE '/media/demo-%' OR video_url LIKE '%commondatastorage%')",
    ).run(`/media/${showId}.mp4`, showId);
  }
  for (let i = 1; i <= 24; i += 1) {
    const pid = `prod-${i}`;
    db.prepare(
      "UPDATE products SET video_url = ? WHERE id = ? AND (video_url = '' OR video_url LIKE '/media/demo-%' OR video_url LIKE '%commondatastorage%')",
    ).run(`/media/${pid}.mp4`, pid);
  }

  // Enrich seeded stores and catalog metadata once where empty
  db.prepare(
    "UPDATE users SET store_name = display_name, store_location = CASE WHEN id = 'user-seller-2' THEN 'New York, NY' ELSE 'Austin, TX' END WHERE role = 'seller' AND store_name = ''",
  ).run();

  const variantDefaults: Array<[string, string, string, string]> = [
    ['prod-4', '["Varsity Red","Black Toe"]', '["US 9.5","US 10","US 10.5","US 11"]', '[{"label":"Condition","value":"Deadstock OG Box"},{"label":"Authenticity","value":"Multi-point Verified"}]'],
    ['prod-5', '["Black / White","Grey Fog"]', '["US 8.5","US 9","US 9.5","US 10"]', '[{"label":"Condition","value":"Brand New in Box"},{"label":"Dispatch","value":"Next Business Day"}]'],
    ['prod-6', '["Washed Charcoal","Faded Black"]', '["M","L","XL"]', '[{"label":"Era","value":"1997 Single-Stitch"},{"label":"Material","value":"100% Combed Cotton"}]'],
    ['prod-7', '["Midnight Black","Silver"]', '["One Size"]', '[{"label":"Battery","value":"Up to 30 Hours ANC"},{"label":"Connectivity","value":"Bluetooth 5.2 + USB-C"}]'],
    ['prod-8', '["Brushed Steel","Matte Black"]', '["40mm"]', '[{"label":"Crystal","value":"Scratch-Resistant Sapphire"},{"label":"Water Resistance","value":"5 ATM"}]'],
    ['prod-9', '["Graphite","Frost White"]', '["75% Layout"]', '[{"label":"Switches","value":"Hot-Swap Tactile"},{"label":"Chassis","value":"CNC Aluminum"}]'],
    ['prod-10', '["Heather Cream","Obsidian","Forest Green"]', '["S","M","L","XL"]', '[{"label":"Fabric","value":"480gsm French Terry"},{"label":"Fit","value":"Boxy Drop-Shoulder"}]'],
    ['prod-16', '["Military Black"]', '["US 9.5","US 10","US 11"]', '[{"label":"Condition","value":"Deadstock Verified"},{"label":"Year","value":"2022 Release"}]'],
    ['prod-23', '["Stonewash Indigo","Washed Black"]', '["30x30","32x32","34x32"]', '[{"label":"Denim Weight","value":"14oz Selvedge"},{"label":"Fit","value":"Relaxed Baggy"}]'],
  ];
  for (const [pid, colors, sizes, specs] of variantDefaults) {
    db.prepare(
      "UPDATE products SET colors = ?, sizes = ?, specs = ? WHERE id = ? AND (colors = '[]' OR specs = '[]')",
    ).run(colors, sizes, specs, pid);
  }
  db.prepare(
    `INSERT OR IGNORE INTO addresses (id, user_id, label, full_name, phone, line1, city, state, postal_code, country, is_default, created_at)
     VALUES ('addr-seed-buyer1', 'user-buyer-1', 'Home', 'Alex Chen', '+1 555-0142', '742 Evergreen Terrace', 'Austin', 'TX', '78701', 'US', 1, ?)`,
  ).run(now);

  db.prepare(
    "UPDATE users SET is_verified = 1 WHERE id IN ('user-seller-1', 'user-seller-2')",
  ).run();
  db.prepare(
    "INSERT OR IGNORE INTO platform_settings (key, value) VALUES ('platform_fee_rate', '0.08'), ('flat_shipping_cents', '499'), ('announcement', ''), ('maintenance_mode', '0')",
  ).run();
}

export function getPlatformSettings(): PlatformSettings {
  const rows = db.prepare('SELECT key, value FROM platform_settings').all() as Array<{ key: string; value: string }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const fee = Number(map.get('platform_fee_rate') ?? 0.08);
  const ship = Number(map.get('flat_shipping_cents') ?? 499);
  return {
    platformFeeRate: Number.isFinite(fee) && fee >= 0 && fee <= 0.35 ? fee : 0.08,
    flatShippingCents: Number.isInteger(ship) && ship >= 0 ? ship : 499,
    announcement: map.get('announcement') ?? '',
    maintenanceMode: map.get('maintenance_mode') === '1',
  };
}

export function recordSuspiciousEvent(params: {
  userId?: string | null;
  username?: string;
  eventType: string;
  severity: 'low' | 'medium' | 'high';
  details: string;
}): void {
  db.prepare(`
    INSERT INTO suspicious_events (id, user_id, username, event_type, severity, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    crypto.randomUUID(),
    params.userId ?? null,
    params.username ?? 'anonymous',
    params.eventType,
    params.severity,
    params.details,
    Date.now(),
  );
}

export function mapUserRow(row: Record<string, unknown>): User {
  return {
    id: String(row.id),
    username: String(row.username),
    email: String(row.email || `${row.username}@shopon.live`),
    displayName: String(row.display_name),
    avatarColor: String(row.avatar_color),
    bio: String(row.bio || ''),
    storeName: String(row.store_name || row.display_name || ''),
    storeLocation: String(row.store_location || ''),
    shippingPolicy: String(
      row.shipping_policy || 'Ships within 1-2 business days via tracked courier.',
    ),
    isVerified: Boolean(row.is_verified),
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

function safeJsonArray<T>(raw: unknown, mapFn: (v: unknown) => T | null): T[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(mapFn).filter((x): x is T => x !== null);
  } catch {
    return [];
  }
}

export function mapProductRow(row: Record<string, unknown>): Product {
  const mediaUrls = safeJsonArray<string>(row.media_urls, (v) => (String(v).trim() ? String(v) : null));
  const colors = safeJsonArray<string>(row.colors, (v) => (String(v).trim() ? String(v).trim() : null));
  const sizes = safeJsonArray<string>(row.sizes, (v) => (String(v).trim() ? String(v).trim() : null));
  const specs = safeJsonArray<ProductSpec>(row.specs, (v) => {
    if (!v || typeof v !== 'object') return null;
    const rec = v as Record<string, unknown>;
    const label = String(rec.label ?? '').trim();
    const value = String(rec.value ?? '').trim();
    return label && value ? { label, value } : null;
  });
  return {
    id: String(row.id),
    sellerId: String(row.seller_id),
    sellerName: String(row.seller_name),
    title: String(row.title),
    description: String(row.description),
    category: String(row.category),
    imageUrl: String(row.image_url),
    videoUrl: String(row.video_url || ''),
    mediaUrls,
    colors,
    sizes,
    specs,
    status: row.status === 'draft' ? 'draft' : 'published',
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
    shippingAddress: String(row.shipping_address || ''),
    selectedVariant: String(row.selected_variant || ''),
    refundReason: row.refund_reason ? String(row.refund_reason) : null,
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
    isQuestion: Boolean(row.is_question),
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
    provider: row.provider === 'razorpay' ? 'razorpay' : 'wallet_test',
    providerOrderId: row.provider_order_id ? String(row.provider_order_id) : null,
    providerPaymentId: row.provider_payment_id ? String(row.provider_payment_id) : null,
    createdAt: Number(row.created_at),
  };
}

export function mapReviewRow(row: Record<string, unknown>): SellerReview {
  return {
    id: String(row.id),
    sellerId: String(row.seller_id),
    buyerId: String(row.buyer_id),
    buyerName: String(row.buyer_name),
    orderId: row.order_id ? String(row.order_id) : null,
    rating: Number(row.rating),
    comment: String(row.comment || ''),
    createdAt: Number(row.created_at),
  };
}

export function mapShipmentRow(row: Record<string, unknown>): ShipmentRecord {
  return {
    id: String(row.id),
    orderId: String(row.order_id),
    provider: row.provider === 'shiprocket' ? 'shiprocket' : 'manual',
    carrierName: String(row.carrier_name || ''),
    shipmentId: row.shipment_id ? String(row.shipment_id) : null,
    trackingNumber: String(row.tracking_number || ''),
    labelUrl: row.label_url ? String(row.label_url) : null,
    status: String(row.status || 'created'),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at || row.created_at),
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

export function mapAddressRow(row: Record<string, unknown>): ShippingAddress {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    label: String(row.label),
    fullName: String(row.full_name),
    phone: String(row.phone || ''),
    line1: String(row.line1),
    city: String(row.city),
    state: String(row.state),
    postalCode: String(row.postal_code),
    country: String(row.country || 'US'),
    isDefault: Boolean(row.is_default),
    createdAt: Number(row.created_at),
  };
}

export function mapQuestionRow(row: Record<string, unknown>): ProductQuestion {
  return {
    id: String(row.id),
    productId: String(row.product_id),
    productTitle: String(row.product_title || ''),
    sellerId: String(row.seller_id),
    buyerId: String(row.buyer_id),
    buyerName: String(row.buyer_name),
    question: String(row.question),
    answer: row.answer ? String(row.answer) : null,
    answeredAt: row.answered_at ? Number(row.answered_at) : null,
    createdAt: Number(row.created_at),
  };
}

export function mapReportRow(row: Record<string, unknown>): ModerationReport {
  return {
    id: String(row.id),
    reporterId: String(row.reporter_id),
    reporterName: String(row.reporter_name),
    targetType: row.target_type as ModerationReport['targetType'],
    targetId: String(row.target_id),
    reason: String(row.reason),
    status: row.status as ModerationReport['status'],
    adminNotes: String(row.admin_notes || ''),
    createdAt: Number(row.created_at),
  };
}

export function mapSuspiciousRow(row: Record<string, unknown>): SuspiciousEvent {
  return {
    id: String(row.id),
    userId: row.user_id ? String(row.user_id) : null,
    username: String(row.username || 'anonymous'),
    eventType: String(row.event_type),
    severity: row.severity as SuspiciousEvent['severity'],
    details: String(row.details),
    createdAt: Number(row.created_at),
  };
}

export function mapDirectMessageRow(row: Record<string, unknown>): DirectMessage {
  return {
    id: String(row.id),
    senderId: String(row.sender_id),
    senderUsername: String(row.sender_username || ''),
    senderName: String(row.sender_name || ''),
    receiverId: String(row.receiver_id),
    receiverUsername: String(row.receiver_username || ''),
    productId: row.product_id ? String(row.product_id) : null,
    productTitle: row.product_title ? String(row.product_title) : null,
    text: String(row.text),
    isRead: Boolean(row.is_read),
    createdAt: Number(row.created_at),
  };
}
