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
| **Max 1,000 items, unsynced never evicted** | Capacity raised to 1,000. Overflow evicts only records with `attempts > 0` (previously synced); unsynced records (`attempts === 0`) always preserved. | `sync-queue.service.ts:58-60`, `sync-queue.service.ts:68-78` |
| **Background task is headless** | No React hooks, no SecureStore, no network — only `FileSystem` and `TaskManager` APIs. | `background-location.ts:80-90` |
| **Single GPS subscription** | `Location.startLocationUpdatesAsync` called once; no duplicate `watchPositionAsync`. | `use-driver-tracking.ts:75-78`, `demo.ts:23` |
| **Background task uses shared queue service** | `background-location.ts` imports `enqueueLocation` from `sync-queue.service.ts`; no duplicate queue logic. | `background-location.ts:8`, `sync-queue.service.ts:21-66` |
| **Atomic file writes (temp + move)** | Queue writes use `.tmp` file then `FileSystem.moveAsync()` — prevents partial writes on crash. | `sync-queue.service.ts:24-29`, `sync-queue.service.ts:62-66` |
| **Storage write failures throw** | `writeAsStringAsync`, `moveAsync`, `deleteAsync` failures propagate as errors; no silent swallow. | `sync-queue.service.ts:68-71`, `sync-queue.service.ts:88-91`, `sync-queue.service.ts:104-107` |

### Synchronization & Retry

| Finding | Detail | Evidence |
|---------|--------|----------|
| **Foreground-only sync** | Sync worker starts/stops with tracking session; does not run in background. | `sync.service.ts:62-75`, `MOBILE-TRACKING-INTEGRATION.md:183-194` |
| **Fixed retry delay (1s), no exponential backoff** | Phase 1 removed exponential backoff; retry delay is fixed at 1,000 ms. Backoff implementation pending. | `sync.service.ts:6`, `sync.service.ts:49` |
| **401 stops sync immediately** | Token expiry treated as fatal; queue preserved for next login. | `sync.service.ts:38-41` |
| **Validation errors (400) not retried** | Prevents infinite loops on bad payloads. | `MOBILE-TRACKING-INTEGRATION.md:180-181` |
| **Manual sync trigger** | UI button calls `triggerSyncOnce()` when pending count > 0. | `use-driver-tracking.ts:118-136` |
| **Shared concurrency protection** | Single `isSyncing` flag guards both `triggerSyncOnce()` and automatic 5s worker; concurrent calls return early. | `sync.service.ts:11-13`, `sync.service.ts:98-100` |
| **Failed records retained after max retries** | Records with `attempts >= 5` are NOT deleted; remain in queue for future sync attempts. | `sync.service.ts:28-33`, `sync.service.ts:44-46` |
| **Successful sync removes only corresponding record** | `dequeueLocation(timestamp)` called only on `result.success === true`; failed records untouched. | `sync.service.ts:35-37` |
| **Records processed in timestamp order** | Queue sorted by timestamp on enqueue; sync iterates in chronological order. | `sync-queue.service.ts:56-57`, `sync.service.ts:26` |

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

| # | Requirement | Why | Priority | Phase 1 Status |
|---|-------------|-----|----------|----------------|
| P1 | **True background sync** — Use `expo-background-fetch` or native WorkManager to submit queue without app foreground. | Current demo loses real-time visibility when driver backgrounds app for hours. | **Must Have** | **Not addressed** |
| P2 | **Token refresh endpoint** — Short-lived access tokens (15–30m) + rotating refresh tokens stored in SecureStore. | 24h JWT expiry forces re-login; no silent refresh. | **Must Have** | **Not addressed** |
| P3 | **HTTPS enforcement + certificate pinning** — All API traffic over TLS; pin backend cert in mobile. | LAN IP + HTTP works for demo only; production requires valid certs. | **Must Have** | **Not addressed** |
| P4 | **Device reboot / auto-start** — Register boot receiver (Android) / background modes (iOS) to restart GPS task. | Demo not tested after reboot; queue persists but GPS may not restart. | **Must Have** | **Not addressed** |
| P5 | **SQLite-backed queue** — Replace JSON file with `expo-sqlite` for atomic writes, transactions, and larger capacity. | File-based queue risks corruption on concurrent read/write; 100-item limit arbitrary. | **Should Have** | **Partially addressed** — atomic writes added, capacity raised to 1,000, but still file-based |
| P6 | **Structured logging & telemetry** — Correlate client sync events with server logs; add Sentry/LogRocket. | Debugging production sync failures requires observability. | **Should Have** | **Not addressed** |
| P7 | **Battery-aware intervals** — Dynamic `timeInterval` based on speed/charging state (e.g., 30s stationary, 5s moving). | Fixed 2s interval drains battery; not tested for 8–10h shifts. | **Should Have** | **Not addressed** |
| P8 | **Offline map tiles / navigation** — Cache map regions for driver route guidance. | Demo has no navigation; production needs offline maps. | **Nice to Have** | **Not addressed** |
| P9 | **Push notifications (admin alerts)** — Geofence breach, offline too long, SOS. | Demo has no alerting channel. | **Nice to Have** | **Not addressed** |
| P10 | **Biometric auth (FaceID/TouchID)** — SecureStore supports it; add optional app-lock. | Extra security for shared devices. | **Nice to Have** | **Not addressed** |
| P11 | **Exponential backoff + jitter for retries** | Fixed 1s delay causes thundering herd on recovery; need 2s→4s→8s→16s→30s ± jitter. | **Must Have** | **Not addressed** — removed in Phase 1 |
| P12 | **Dead-letter / durable retention for failed queue items** | Queue overflow evicts `attempts > 0` records which may be unsynced; need guaranteed retention. | **Critical** | **Partially addressed** — unsynced (`attempts === 0`) preserved, but failed records with attempts > 0 still evicted |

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
| **Queue overflow evicts potentially unsynced records** | Records with `attempts > 0` are evicted at capacity; these may have failed their last sync attempt and remain unsynchronized. | Implement dead-letter queue or SQLite with durable retention (P12); do not rely on `attempts > 0` as "synced" proxy. |
| **Exponential backoff not implemented** | Fixed 1s retry delay; no jitter; thundering herd risk when connectivity restored. | Implement capped exponential backoff with jitter (P11). |
| **Core sync logic not fully unit-tested** | ESM module mocking limitations prevent clean isolation of `syncPendingLocations` / `triggerSyncOnce`. | Add integration tests with real queue service; use `jest.unstable_mockModule` pattern or test via public API only. |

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
| `mobile/src/services/sync-queue.service.ts` | Queue service | Deduplication, 1,000-item cap, atomic writes, error handling |
| `mobile/src/services/sync.service.ts` | Sync worker | Foreground polling, retry delay, 401 handling, concurrency guard |
| `mobile/src/services/tracking.service.ts` | API client | JWT auth, submitLocation, error mapping |
| `mobile/src/services/auth.service.ts` | Auth service | SecureStore, token persistence, web fallback |
| `mobile/src/hooks/use-driver-tracking.ts` | Tracking hook | Permissions, GPS start/stop, sync worker lifecycle, AppState |
| `mobile/src/utils/location-storage.ts` | Latest location | File read/write for UI |
| `mobile/src/constants/demo.ts` | Config | Intervals, task name, foreground notification |
| `mobile/src/types/tracking.ts` | Types | LocationSnapshot, TrackingError, TrackingStatus |
| `mobile/src/services/__tests__/sync-queue.service.test.ts` | Unit tests | 13 tests: enqueue, dequeue, increment, capacity, atomic writes |
| `mobile/src/services/__tests__/sync.service.test.ts` | Unit tests | 7 tests: worker lifecycle, pending count delegation |
| `admin/src/app/api/v1/tracking/location/route.ts` | Ingest API | Validation, driver/truck binding, Prisma create |
| `admin/src/app/api/v1/tracking/latest/route.ts` | Fleet API | DISTINCT ON query, admin auth |
| `admin/prisma/schema.prisma` | Data model | User/Role, Driver, Truck, LocationHistory, indexes |

---

## Document Maintenance

- **Update after** each physical-device test session (battery, reboot, background sync).
- **Move items** from "Known Risks" → "Lessons Learned" once validated.
- **Re-prioritize** based on fleet operator feedback.
- **Version** this doc alongside app releases (e.g., `v0.1-demo`, `v1.0-prod`).

---

## 7. Phase 1 Implementation Status (Offline GPS Queue Reliability)

> **Scope**: Phase 1 addressed offline GPS queue data loss and synchronization reliability.  
> **Status**: Code complete, unit tests passing. Physical-device testing **NOT** performed.

### 7.1 Completed Improvements (Implemented in Code)

| # | Improvement | Implementation Detail | Files Changed |
|---|-------------|----------------------|---------------|
| 1 | **Failed records retained after max retries** | Records no longer deleted after 5 attempts; `MAX_RETRIES` used only for logging/backoff. Failed items stay in queue for future sync cycles. | `sync-queue.service.ts`, `sync.service.ts` |
| 2 | **Queue capacity increased 100 → 1,000** | Capacity raised to 1,000 records. Overflow strategy: evict only records with `attempts > 0` (previously synced); unsynced records (`attempts === 0`) never evicted. | `sync-queue.service.ts` |
| 3 | **Shared concurrency protection** | Single `isSyncing` flag protects both `triggerSyncOnce()` (manual) and the automatic 5s sync worker. Concurrent calls return early without duplicate sync. | `sync.service.ts` |
| 4 | **Background GPS uses shared queue service** | `background-location.ts` now imports `enqueueLocation` from `sync-queue.service.ts`; removed duplicate queue logic (~50 lines). | `background-location.ts`, `sync-queue.service.ts` |
| 5 | **Atomic file writes (temp + move)** | Queue writes go to `.tmp` file then `FileSystem.moveAsync()` — prevents partial writes on crash/power loss. | `sync-queue.service.ts` |
| 6 | **Storage write failures surfaced as errors** | `writeAsStringAsync`, `moveAsync`, `deleteAsync` failures now throw; no silent swallow. Callers can react (retry, alert, log). | `sync-queue.service.ts` |
| 7 | **Successful sync removes only corresponding record** | `dequeueLocation(timestamp)` called only on `result.success === true`; failed records remain untouched. | `sync.service.ts` |
| 8 | **Timestamp ordering preserved** | Queue sorted by `snapshot.timestamp` on every enqueue; sync processes in chronological order. | `sync-queue.service.ts`, `sync.service.ts` |

### 7.2 Verification Results

| Check | Result |
|-------|--------|
| Automated tests | **20 passing** (13 queue, 7 sync worker/delegation) |
| Lint (`expo lint`) | **0 errors, 0 warnings** |
| TypeScript (`tsc --noEmit`) | **Passing** |
| Physical Android testing | **NOT PERFORMED** |

### 7.3 Remaining Limitations (Not Addressed in Phase 1)

| Limitation | Detail | Priority |
|------------|--------|----------|
| **No exponential backoff** | Retry delay fixed at 1,000 ms; no jitter, no backoff curve. | High |
| **Sync service core logic not fully unit-tested** | ESM module mocking limitations prevent clean isolation of `syncPendingLocations` / `triggerSyncOnce`; tests cover worker lifecycle and delegation only. | Medium |
| **File-based storage remains** | JSON file on filesystem; no transactions, no WAL, no corruption recovery beyond atomic move. | High |
| **Queue overflow still risks data loss** | Evicts records with `attempts > 0` — these may be **unsynchronized** if the prior sync attempt failed. A production retention strategy (dead-letter queue, SQLite, cloud backup) is still needed. | **Critical** |
| **Physical-device / offline-to-online validation pending** | No real-device test of: background task survival, queue persistence across reboot, cellular handover, battery impact, true offline→online sync. | **Critical** |

### 7.4 Risk Classification (Post-Phase 1)

| Priority | Risk | Status |
|----------|------|--------|
| **Critical** | Queue overflow evicts potentially unsynced records (`attempts > 0` ≠ synced) | **Implemented fix incomplete** — records with failed attempts are still evicted |
| **Critical** | No physical-device validation of offline queue survival, background task, reboot | **Untested** |
| **High** | No exponential backoff; fixed 1s retry interval may cause thundering herd | **Not implemented** |
| **High** | File-based queue lacks transactions, corruption recovery, observability | **Not addressed** |
| **Medium** | Core sync logic not fully unit-tested due to ESM mocking constraints | **Known limitation** |
| **Medium** | Background sync still foreground-only (P1 from Production Requirements) | **Not addressed** |