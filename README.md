# SHOPON — Live Commerce & Real-Time Auction Platform

**SHOPON** is a full-stack mobile-first live-commerce application (Web + PWA + Capacitor Android) transformed from the Whatnot MVP baseline. It combines an **Instagram Reels / TikTok-style vertical swipe discovery feed**, **live WebRTC video shopping rooms**, an **authoritative real-time auction engine**, **cart & test-mode payment checkout**, **order tracking**, **seller studio**, and an **RBAC-protected admin console**.

## Architecture & Tech Stack

- **Frontend (`client/`):** React 19 + TypeScript + Vite, mobile-first UI (`#FF3B5C → #F50068` brand theme), vertical snap-scroll feed, Capacitor 9 Android wrapper (`com.shopon.live`).
- **Backend (`server/`):** Node.js + Express 5 + Socket.IO + built-in SQLite (`node:sqlite` `DatabaseSync`), `scrypt` password hashing + HMAC-SHA256 Bearer auth + role-based access control (`buyer`, `seller`, `admin`).
- **Live Streaming (`server/src/services/videoProvider.ts` & `client/src/components/LiveVideoStage.tsx`):** WebRTC P2P camera/mic signaling over Socket.IO, Demo Studio canvas stream fallback, and live MP4 reel/stream playback.
- **Test-Mode Payment Workflow (`server/src/routes/cart.ts`):** Two-step `PaymentIntent` (`POST /api/checkout/intent` → `POST /api/checkout/confirm`). Orders are **never** marked `paid` unless payment confirmation succeeds.

## Demo Accounts (Password: `shopon1234`)

- **Seller 1:** `seller1@shopon.live` (`@cardvault_live`)
- **Seller 2:** `seller2@shopon.live` (`@kicks_plug_nyc`)
- **Buyer 1:** `buyer1@shopon.live` (`@collector_alex`)
- **Buyer 2:** `buyer2@shopon.live` (`@grail_hunter_maya`)
- **Admin:** `admin@shopon.live` (`@shopon_admin`)

## Running Locally

```bash
npm install
npm run install:all
npm run dev
```

- **Web App:** `http://localhost:5173` (or next free Vite port)
- **Backend API & Socket.IO:** `http://localhost:4000`
- **Build Web + Server:** `npm run build`
- **Run Unit + E2E Integration Tests:** `npm test`

## Android APK & Signed AAB Builds

The Capacitor Android project lives in `client/android/` (`applicationId: com.shopon.live`) with SHOPON icons, splash screens, and camera/audio WebView permissions configured in `MainActivity.java` and `AndroidManifest.xml`.

```powershell
cd client
npm run build
npx cap sync android
cd android
.\gradlew.bat assembleDebug assembleRelease bundleRelease
```

Generated build outputs:
- `client/android/app/build/outputs/apk/debug/app-debug.apk`
- `client/android/app/build/outputs/apk/release/app-release.apk`
- `client/android/app/build/outputs/bundle/release/app-release.aab`
