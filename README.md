# Thryve Customer Web App

A standalone, mobile-first React PWA for joining and tracking a salon queue.

## Prerequisites
- Node.js 20 or newer
- npm
- Access to the Thryve backend API

## Install
```powershell
cd "C:\Users\LOQ\Desktop\thryve\thryve webapp"
npm install
Copy-Item .env.example .env
```

Set `VITE_API_BASE_URL` to the external backend’s `/api/v1` base URL.
Set `VITE_REALTIME_URL` to the external backend origin if Socket.IO is available.

## Run
```powershell
npm run dev
```

Open `http://localhost:5173/s/<salon-slug>`.

## Validation
```powershell
npm run typecheck
npm run lint
npm test
npm run build
npm run dev
```

## External backend
The app does not contain a backend or imports from the existing backend. API calls are isolated in feature API modules and use `VITE_API_BASE_URL`.

Public endpoints:
- `GET /public/salons/:slug`
- `GET /public/salons/:slug/services`
- `GET /public/salons/:slug/queue`
- `POST /public/salons/:slug/visits`
- `POST /public/tracking/status`

Queue joins require an `Idempotency-Key` header; the app generates a stable key for each submission attempt.

## PWA
The manifest and standalone icon are in `public/`. The production service worker caches only app-shell assets and never caches API responses or customer/queue data as authoritative. Offline navigation shows an internet-connection fallback. Installation is optional.
