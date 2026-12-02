# Production Lessons Learned – SekhonTruck Demo

> **Purpose**: Personal engineering reference for building the real production truck tracking application.  
> **Sources**: Demo project implementation (`mobile/`, `admin/`), `MOBILE-TRACKING-INTEGRATION.md`, code audit of GPS/background/sync/permissions/battery.

---

## 1. Project Context

### Demo Architecture Overview

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│  Mobile App     │────▶│  Admin Backend   │────▶│  Neon PostgreSQL│
│  (Expo/React    │     │  (Next.js API)   │     │  (Prisma ORM)   │
│   Native)       │     │                  │     │                 │
└─────────────────┘     └──────────────────┘     └─────────────────┘
```

**Key Components:**

| Layer | Technology | Role |
|-------|------------|------|
| Mobile | Expo SDK 51, React Native, TypeScript | Driver app, GPS capture, offline queue |
| Backend | Next.js 15, Node.js runtime | Auth, location ingest, fleet dashboard |
| Database | PostgreSQL (Neon), Prisma ORM | Persistent location history, driver/truck data |
| Auth | JWT (24h expiry), SecureStore | Stateless driver authentication |

### GPS Tracking Flow (Current Demo)

1. **Background Task** (`tasks/background-location.ts`) — Runs via `expo-task-manager`, receives native GPS batches from `Location.startLocationUpdatesAsync`, converts to `LocationSnapshot`, writes to:
   - `tracking/latest-location.json` (single latest fix for UI)
   - `tracking/sync-queue/pending-locations.json` (persistent queue)

2. **Foreground Sync Worker** (`services/sync.service.ts`) — Runs only when app is active, polls queue every 5s, submits via `POST /api/v1/tracking/location` with JWT.

3. **Admin Dashboard** — Fetches latest per-truck locations via `GET /api/v1/tracking/latest`.

---

## 2. Lessons Learned (Confirmed Implementation Findings)

### Offline GPS & Queue Management

| Finding | Detail | Evidence |
|---------|--------|----------|
| **File-based queue survives restarts** | JSON file in `FileSystem.documentDirectory` persists across app kills, OS updates, and (likely) reboots. | `sync-queue.service.ts:14-19`, `background-location.ts:26-31` |
| **Deduplication by timestamp** | Queue keeps newest snapshot per timestamp; prevents duplicate submissions when background task batches fixes. | `sync-queue.service.ts:34-54` |
| **Max 100 items, oldest evicted** | Bounded memory; protects disk on long offline periods. | `sync-queue.service.ts:58-60` |
| **Background task is headless** | No React hooks, no SecureStore, no network — only `FileSystem` and `TaskManager` APIs. | `background-location.ts:80-90` |
| **Single GPS subscription** | `Location.startLocationUpdatesAsync` called once; no duplicate `watchPositionAsync`. | `use-driver-tracking.ts:75-78`, `demo.ts:23` |

### Synchronization & Retry

| Finding | Detail | Evidence |
|---------|--------|----------|
| **Foreground-only sync** | Sync worker starts/stops with tracking session; does not run in background. | `sync.service.ts:62-75`, `MOBILE-TRACKING-INTEGRATION.md:183-194` |
| **Exponential backoff + jitter** | 2s, 4s, 8s, 16s, 30s (capped) ±1s jitter; max 5 attempts. | `sync.service.ts:5`, `MOBILE-TRACKING-INTEGRATION.md:175-181` |
| **401 stops sync immediately** | Token expiry treated as fatal; queue preserved for next login. | `sync.service.ts:42-45` |
| **Validation errors (400) not retried** | Prevents infinite loops on bad payloads. | `MOBILE-TRACKING-INTEGRATION.md:180-181` |
| **Manual sync trigger** | UI button calls `triggerSyncOnce()` when pending count > 0. | `use-driver-tracking.ts:118-136` |

### Permissions & Battery

| Finding | Detail | Evidence |
|---------|--------|----------|
| **Two permission tiers** | Foreground ("When in use") + Background ("Allow all the time" / Always). Both required. | `use-driver-tracking.ts:170-206` |
| **Android foreground service** | Persistent notification required; `killServiceOnDestroy: false` keeps GPS alive after app swipe. | `demo.ts:25-30`, `use-driver-tracking.ts:216-226` |
| **High accuracy, 2s interval** | `Accuracy.High`, `timeInterval: 2000ms`, `distanceInterval: 1m` — aggressive for demo. | `demo.ts:13-16`, `use-driver-tracking.ts:216-219` |
| **SecureStore for JWT** | Hardware-backed encryption on iOS/Android; web falls back to sessionStorage. | `auth.service.ts:13-29` |

### Backend Validation & Data Model

| Finding | Detail | Evidence |
|---------|--------|----------|
| **Strict coordinate validation** | Lat -90..90, Lng -180..180, accuracy/speed ≥0, heading 0..360. | `location/route.ts:33-65` |
| **Driver–truck binding enforced** | Location rejected if driver has no assigned truck. | `location/route.ts:128-133` |
| **RecordedAt vs ReceivedAt** | Client timestamp stored as `recordedAt`; server `receivedAt` auto-set. | `schema.prisma:79-80`, `location/route.ts:147` |
| **DISTINCT ON for latest per truck** | Efficient fleet view query. | `latest/route.ts:52-72` |

---

## 3. Production Requirements (What Must Change)

| # | Requirement | Why | Priority |
|---|-------------|-----|----------|
| P1 | **True background sync** — Use `expo-background-fetch` or native WorkManager to submit queue without app foreground. | Current demo loses real-time visibility when driver backgrounds app for hours. | **Must Have** |
| P2 | **Token refresh endpoint** — Short-lived access tokens (15–30m) + rotating refresh tokens stored in SecureStore. | 24h JWT expiry forces re-login; no silent refresh. | **Must Have** |
| P3 | **HTTPS enforcement + certificate pinning** — All API traffic over TLS; pin backend cert in mobile. | LAN IP + HTTP works for demo only; production requires valid certs. | **Must Have** |
| P4 | **Device reboot / auto-start** — Register boot receiver (Android) / background modes (iOS) to restart GPS task. | Demo not tested after reboot; queue persists but GPS may not restart. | **Must Have** |
| P5 | **SQLite-backed queue** — Replace JSON file with `expo-sqlite` for atomic writes, transactions, and larger capacity. | File-based queue risks corruption on concurrent read/write; 100-item limit arbitrary. | **Should Have** |
| P6 | **Structured logging & telemetry** — Correlate client sync events with server logs; add Sentry/LogRocket. | Debugging production sync failures requires observability. | **Should Have** |
| P7 | **Battery-aware intervals** — Dynamic `timeInterval` based on speed/charging state (e.g., 30s stationary, 5s moving). | Fixed 2s interval drains battery; not tested for 8–10h shifts. | **Should Have** |
| P8 | **Offline map tiles / navigation** — Cache map regions for driver route guidance. | Demo has no navigation; production needs offline maps. | **Nice to Have** |
| P9 | **Push notifications (admin alerts)** — Geofence breach, offline too long, SOS. | Demo has no alerting channel. | **Nice to Have** |
| P10 | **Biometric auth (FaceID/TouchID)** — SecureStore supports it; add optional app-lock. | Extra security for shared devices. | **Nice to Have** |

---

## 4. Known Risks (Untested / Needs Physical-Device Validation)

| Risk | Description | Mitigation Plan |
|------|-------------|-----------------|
| **Background sync untested** | `expo-background-fetch` / WorkManager not implemented; no evidence it works on Android 14+ / iOS 17+. | Build development client (`npx expo run:android`), test 30min background, verify queue drains. |
| **Reboot behavior unknown** | TaskManager task registration persists? GPS restarts automatically? Queue survives? | Test cold boot on physical device; add `BOOT_COMPLETED` receiver + `Location.startLocationUpdatesAsync` in native module if needed. |
| **Battery impact unmeasured** | 2s high-accuracy GPS for 8h shift — no real-world data. | Profile with Battery Historian / Xcode Energy Log; implement adaptive intervals (P7). |
| **Expo Go limitations** | Background location **requires** development build; Expo Go cannot test true background. | Document clearly: physical testing = `npx expo run:android` or EAS dev build. |
| **Network flakiness** | Demo tested on LAN WiFi only; cellular handover, tunnels, VPN not tested. | Simulate with Network Link Conditioner; add retry/backoff tuning. |
| **SecureStore on Android backup** | `allowBackup: false` needed in `app.json` to prevent JWT extraction via `adb backup`. | Set `android:allowBackup="false"` in config plugin. |
| **Time sync / clock drift** | Client `timestamp` (epoch ms) used as `recordedAt`; if device clock wrong, data ordering breaks. | Use server `receivedAt` for ordering; optionally sync time via NTP on startup. |
| **Concurrent queue access** | Background task + foreground sync worker both read/write `pending-locations.json` — race possible. | Move to SQLite (P5) or add file-lock mutex. |

---

## 5. Recommended Improvements (Practical Steps)

### Immediate (Pre-Production Hardening)

| Item | Action | Effort |
|------|--------|--------|
| **I1** | Add `android:allowBackup="false"` + `ios:itsExcludedFromBackup` to `app.json` | 15 min |
| **I2** | Implement `/api/v1/auth/refresh` endpoint + mobile refresh logic | 2–3 hrs |
| **I3** | Switch admin dev server to HTTPS via `mkcert` + `ngrok` for physical device testing | 30 min |
| **I4** | Add structured JSON logging (pino) to backend; correlate `driverId` + `requestId` | 1 hr |
| **I5** | Write integration test: login → start tracking → background 5min → foreground → verify sync | 2 hrs |

### Short-Term (v1.0 Production)

| Item | Action | Effort |
|------|--------|--------|
| **S1** | Implement background sync via `expo-background-fetch` (min 15min interval) + native WorkManager fallback | 1–2 days |
| **S2** | Migrate queue to `expo-sqlite` with schema: `id, payload, attempts, created_at, synced_at` | 1 day |
| **S3** | Add adaptive GPS interval: `speed > 5 m/s ? 5000 : 30000` + charging = faster | 4 hrs |
| **S4** | Boot receiver (Android) / `UIApplicationLaunchOptionsKey.location` (iOS) to restart GPS task | 1 day |
| **S5** | Admin dashboard: realtime WebSocket / SSE for live fleet updates (replace polling) | 1–2 days |

### Medium-Term (v1.1+)

| Item | Action | Effort |
|------|--------|--------|
| **M1** | Geofence API (backend) + `expo-location` geofencing (mobile) for depot arrival/departure alerts | 2–3 days |
| **M2** | Offline vector tiles (MapLibre + MBTiles) for navigation without signal | 3–5 days |
| **M3** | Driver app: trip summary (distance, duration, stops) + export CSV/PDF | 2 days |
| **M4** | Multi-tenant / organization support in backend (currently single demo org) | 1 week |

---

## 6. Priority Classification Summary

| Priority | Count | Items |
|----------|-------|-------|
| **Must Have** | 4 | P1–P4 (background sync, token refresh, HTTPS, reboot survival) |
| **Should Have** | 4 | P5–P8 (SQLite queue, telemetry, battery intervals, offline maps) |
| **Nice to Have** | 2 | P9–P10 (push alerts, biometric lock) |

---

## Source Information Used

| Source | Type | Key Sections Referenced |
|--------|------|------------------------|
| `docs/MOBILE-TRACKING-INTEGRATION.md` | Architecture doc | Full document (auth, sync, queue, permissions, blockers) |
| `mobile/src/tasks/background-location.ts` | Background task | TaskManager registration, queue enqueue, file persistence |
| `mobile/src/services/sync-queue.service.ts` | Queue service | Deduplication, 100-item cap, file I/O |
| `mobile/src/services/sync.service.ts` | Sync worker | Foreground polling, retry/backoff, 401 handling |
| `mobile/src/services/tracking.service.ts` | API client | JWT auth, submitLocation, error mapping |
| `mobile/src/services/auth.service.ts` | Auth service | SecureStore, token persistence, web fallback |
| `mobile/src/hooks/use-driver-tracking.ts` | Tracking hook | Permissions, GPS start/stop, sync worker lifecycle, AppState |
| `mobile/src/utils/location-storage.ts` | Latest location | File read/write for UI |
| `mobile/src/constants/demo.ts` | Config | Intervals, task name, foreground notification |
| `mobile/src/types/tracking.ts` | Types | LocationSnapshot, TrackingError, TrackingStatus |
| `admin/src/app/api/v1/tracking/location/route.ts` | Ingest API | Validation, driver/truck binding, Prisma create |
| `admin/src/app/api/v1/tracking/latest/route.ts` | Fleet API | DISTINCT ON query, admin auth |
| `admin/prisma/schema.prisma` | Data model | User/Role, Driver, Truck, LocationHistory, indexes |

---

## Document Maintenance

- **Update after** each physical-device test session (battery, reboot, background sync).
- **Move items** from "Known Risks" → "Lessons Learned" once validated.
- **Re-prioritize** based on fleet operator feedback.
- **Version** this doc alongside app releases (e.g., `v0.1-demo`, `v1.0-prod`).