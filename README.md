# Whatnot Live — Mobile-First Clone (React + Node.js)

A full-stack replication of **Whatnot's** mobile live-shopping and real-time auction experience built with **React + TypeScript (Vite)** and **Node.js (Express + Socket.IO + built-in `node:sqlite`)**.

## Key Features

1. **Mobile-First Whatnot iOS Interface (`client/`)**
   - Light discovery feed with category chips, search, 2-column portrait show cards, and 5-tab navigation (`Home`, `Browse`, `Sell`, `Activity`, `Profile`).
   - Full-bleed dark `9:16` live stream room with transparent chat overlay, floating giveaway pill, slide-up **Show Shop** bottom sheet, and **Slide to Bid** gesture track (`SwipeToBid.tsx`).

2. **Authoritative Real-Time Auction Engine (`server/src/realtime/auctionEngine.ts`)**
   - Server-synced countdown (`endsAt` epoch ms) with **Proxy / Max Bidding** (hidden max bids never leaked to clients).
   - **Anti-Snipe (`+5s`) vs. Sudden Death** auction timers.
   - **Atomic Settlement**: Auction wins and Buy-It-Now purchases update inventory, create orders (`$4.99` shipping + `8%` fee), debit buyer wallet, and credit seller payout in a SQLite transaction.

3. **Live Video Streaming & Demo Bot (`server/src/realtime/socketHandlers.ts`)**
   - Built-in WebRTC peer-to-peer signaling over Socket.IO supporting both host webcam and an animated **Demo Studio Stream** (`canvas.captureStream(30)`).
   - Includes a **Sim Bid** button inside live rooms to trigger a simulated rival bid for single-tab demos.

## Prerequisites & Running Locally

- **Node.js 22.5+** (uses built-in `node:sqlite`; tested on Node `v26.14.0`).

```bash
# 1. Install root, server, and client dependencies
npm install
npm run install:all

# 2. Start both backend (port 4000) and frontend (port 5173)
npm run dev
```

## Quick Mentor Demo Guide

1. Open the local URL printed by Vite (e.g. `http://localhost:5173`).
2. Tap **Switch Seller / Buyer** above the phone frame and pick **`@cardvault_live`** (seller).
3. Open **`$1 Start Vintage & PSA 10 Slabs Night!`**:
   - Tap **Go Live** on the right rail to start the simulated live video stream.
   - Tap **Run Auction** in the bottom dock to start the timer.
4. Switch account to **`@collector_alex`** (or open a second browser tab):
   - Drag the yellow **Slide to Bid** slider to place a bid, or tap **Custom** for proxy max bidding.
   - Tap **Sim Bid** on the right rail to simulate a rival bidder and see `+5s` anti-snipe in action.
   - Tap **Shop** for Buy-It-Now items and the **Giveaway** pill to enter/draw live giveaways.

## Scripts

- `npm run dev` — Start backend (`tsx watch`) and frontend (`vite`).
- `npm run build` — Type-check and build both `server` and `client`.
- `npm test` — Run 6 unit tests for proxy bidding, anti-snipe, sudden death, and seller guards.
