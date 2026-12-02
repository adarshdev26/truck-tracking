# Mobile Tracking Integration

This document describes the driver mobile app integration with the GPS tracking backend APIs.

## Overview

The mobile app (Expo React Native) now integrates with the admin backend for:
- Driver authentication (JWT-based)
- GPS location submission
- Background location tracking with foreground sync

## Architecture

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│  Mobile App     │────▶│  Admin Backend   │────▶│  Neon PostgreSQL│
│  (Expo/React    │     │  (Next.js API)   │     │  (Prisma ORM)   │
│   Native)       │     │                  │     │                 │
└─────────────────┘     └──────────────────┘     └─────────────────┘
        │                       │                        │
        │ 1. POST /auth/login   │                        │
        │◀── JWT token ─────────│                        │
        │                       │                        │
        │ 2. Background GPS     │                        │
        │    (TaskManager)      │                        │
        │                       │                        │
        │ 3. Save to local      │                        │
        │    file + queue       │                        │
        │                       │                        │
        │ 4. Foreground sync    │                        │
        │    worker polls queue │                        │
        │    POST /tracking/    │                        │
        │    location           │                        │
        │                       │                        │
        │ 5. Admin retrieves    │                        │
        │    GET /tracking/     │                        │
        │    latest             │                        │
```

## API Configuration

### Environment Variables

Create `mobile/.env` from `mobile/.env.example`:

```bash
cp mobile/.env.example mobile/.env
```

Edit `mobile/.env`:

```env
EXPO_PUBLIC_API_BASE_URL=http://YOUR_COMPUTER_LAN_IP:3000
```

### Physical Device Testing

**Important:** For physical Android devices, you **cannot** use `localhost` or `127.0.0.1`. The mobile device and development computer must be on the same network.

1. Find your computer's LAN IP:
   ```bash
   # macOS/Linux
   ifconfig | grep "inet " | grep -v 127.0.0.1
   
   # Windows
   ipconfig
   ```

2. Update `.env` with your LAN IP:
   ```env
   EXPO_PUBLIC_API_BASE_URL=http://192.168.1.100:3000
   ```

3. Ensure the admin backend binds to `0.0.0.0` (not just localhost):
   ```bash
   # In admin/package.json, ensure dev script uses 0.0.0.0
   "dev": "next dev -H 0.0.0.0"
   ```

4. Restart both servers:
   ```bash
   # Terminal 1 - Admin backend
   cd admin && npm run dev
   
   # Terminal 2 - Mobile app
   cd mobile && npx expo start
   ```

5. On your physical device, scan the QR code from Expo Go or development build.

### Expo Public Variables

- Only `EXPO_PUBLIC_*` variables are embedded in the app bundle
- Never put secrets (JWT_SECRET, DATABASE_URL) in `EXPO_PUBLIC_*` variables
- The API base URL is safe to expose as it's a public endpoint

## Authentication Flow

### Login Screen (`/login`)

1. Driver enters username/password (demo: `driver` / `driver123`)
2. App calls `POST /api/v1/auth/login`
3. Backend validates against `DRIVER_USERNAME`/`DRIVER_PASSWORD` in `.env`
4. Returns JWT with `role: "DRIVER"`
5. App stores JWT in **SecureStore** (encrypted, hardware-backed on iOS/Android)
6. App verifies role is DRIVER (rejects ADMIN tokens)
7. Navigates to `/tracking`

### Session Restoration

On app startup:
1. `useAuth` hook calls `restoreSession()`
2. Reads token from SecureStore
3. If valid token exists, sets `isAuthenticated = true`
4. User goes directly to tracking screen (no login required)

### Logout

1. Clears token from SecureStore
2. Resets auth state
3. Navigates to `/login`

### Token Expiry

- JWT expires in 24 hours (configured in backend)
- On 401 response, sync service stops and auth would redirect to login
- For production: implement token refresh endpoint

## GPS Synchronization Architecture

### Background Location Capture (Unchanged)

The existing `background-location.ts` TaskManager task:
1. Receives native GPS updates from `Location.startLocationUpdatesAsync`
2. Converts to `LocationSnapshot` via `toLocationSnapshot()`
3. Saves latest to `FileSystem.documentDirectory/tracking/latest-location.json`
4. **NEW:** Also enqueues to sync queue file

### Sync Queue (`sync-queue.service.ts`)

Persistent queue stored as JSON file:
```
FileSystem.documentDirectory/tracking/sync-queue/pending-locations.json
```

Each queued item:
```typescript
{
  snapshot: LocationSnapshot,
  attempts: number,
  lastAttempt: number,
  createdAt: number
}
```

Features:
- Deduplicates by timestamp (keeps newest)
- Max 100 items (oldest removed first)
- Survives app restarts
- Background-task safe (uses only FileSystem)

### Foreground Sync Worker (`sync.service.ts`)

Runs only when app is in foreground:
1. Started via `startSyncWorker(5000)` when tracking begins
2. Polls queue every 5 seconds
3. For each pending item:
   - Increments attempt counter
   - Calls `submitLocation()` with JWT auth
   - On success: removes from queue
   - On 401: stops sync (token expired)
   - On other errors: keeps in queue for retry
4. Stops via `stopSyncWorker()` when tracking ends

### Retry Strategy

- Max 5 retries per location
- Exponential backoff: 2s, 4s, 8s, 16s, 30s (capped)
- Jitter added (±1s) to prevent thundering herd
- Validation errors (400) not retried indefinitely
- Network errors retried until max attempts

### Background Sync Limitation

**Current implementation: Foreground-only sync**

The background TaskManager task cannot:
- Access SecureStore (JWT)
- Make network requests reliably
- Run arbitrary JavaScript for extended periods

**Interim solution:** Queue persists locally; sync runs when app returns to foreground.

**Future enhancement:** Use `expo-background-fetch` or native background sync APIs for true background submission.

## Tracking Screen Updates

### New UI Elements

1. **Session Status Card** - Shows:
   - Session: Active/Inactive
   - GPS Tracking: Active/Stopped
   - Server Sync: Up to date / X pending / Syncing...

2. **Last Successful Sync** - Timestamp of last successful API submission

3. **Sync Error State** - Displays error if sync failing

4. **Manual Sync Button** - Appears when pending count > 0

5. **Logout Button** - In header

6. **Button Labels Changed**:
   - "Start Tracking" → "Start Journey"
   - "Stop Tracking" → "Stop Journey"

### Speed Display

- GPS speed received in m/s (native)
- Displayed in km/h via `formatSpeed()` utility
- Backend stores m/s; conversion only for display

## Running the Project

### Prerequisites

1. Node.js 20+
2. Expo CLI: `npm install -g expo-cli`
3. Admin backend running with valid Neon database

### Start Admin Backend

```bash
cd admin
# Ensure .env has valid DATABASE_URL, DIRECT_URL, JWT_SECRET, demo credentials
npm run dev
# Runs on http://0.0.0.0:3000
```

### Start Mobile App

```bash
cd mobile
# Ensure .env has correct EXPO_PUBLIC_API_BASE_URL
npx expo start
```

### Testing Checklist

#### Authentication
- [ ] Login with valid driver credentials → JWT stored, navigate to tracking
- [ ] Login with invalid credentials → error shown
- [ ] Login with admin credentials → rejected ("Driver account required")
- [ ] App restart → session restored, no login required
- [ ] Logout → token cleared, back to login screen

#### GPS Tracking
- [ ] Start Journey → permissions requested, GPS starts
- [ ] Background permission → "Allow all the time" required
- [ ] Stop Journey → GPS stops, sync worker stops
- [ ] Location updates appear in UI (latitude, longitude, accuracy, speed, heading)
- [ ] Speed displayed in km/h

#### Sync
- [ ] Start Journey → sync worker starts
- [ ] Location submitted → appears in pending count, then synced
- [ ] Last sync timestamp updates
- [ ] Manual sync button works
- [ ] Stop Journey → pending count preserved
- [ ] App restart → pending queue survives, sync resumes

#### Error Handling
- [ ] Network offline → locations queued, sync retries on reconnect
- [ ] Invalid token (401) → sync stops, would redirect to login
- [ ] Invalid coordinates (400) → not retried indefinitely

## File Structure

```
mobile/
├── .env.example                    # API URL template
├── src/
│   ├── lib/
│   │   └── api.ts                  # API base URL & endpoint config
│   ├── services/
│   │   ├── auth.service.ts         # Login, token storage (SecureStore)
│   │   ├── tracking.service.ts     # Submit location to backend
│   │   ├── sync-queue.service.ts   # Persistent local queue (FileSystem)
│   │   └── sync.service.ts         # Foreground sync worker
│   ├── hooks/
│   │   ├── use-auth.ts             # Auth state management
│   │   └── use-driver-tracking.ts  # GPS + sync integration
│   ├── screens/
│   │   ├── driver-login-screen.tsx # Login UI
│   │   └── driver-tracking-screen.tsx # Updated tracking UI
│   ├── tasks/
│   │   └── background-location.ts  # Background GPS + queue enqueue
│   └── app/
│       ├── _layout.tsx             # Root layout + task registration
│       ├── index.tsx               # Auth gate (redirects)
│       ├── login/index.tsx         # Login route
│       └── tracking/index.tsx      # Tracking route
```

## Dependencies Added

- `expo-secure-store` - Encrypted JWT storage (added via `npx expo install`)

## Remaining Blockers for Physical Device Testing

1. **Admin backend needs real Neon database** - Update `admin/.env` with actual `DATABASE_URL` and `DIRECT_URL`
2. **Network connectivity** - Computer and phone must be on same WiFi/LAN
3. **Backend CORS** - Ensure Next.js allows requests from mobile IP (default allows all in dev)
4. **Expo Go limitations** - Background location requires development build (`npx expo run:android` / `npx expo run:ios`)
5. **Android foreground service** - Notification permissions needed for background tracking

## Security Notes

- JWT stored in SecureStore (not AsyncStorage)
- API base URL is public (EXPO_PUBLIC_)
- No secrets in mobile app bundle
- HTTPS required for production (use ngrok/tunnel for local testing)
- Token validation on backend for every request

## Future Enhancements

1. **Token refresh** - Add refresh token endpoint
2. **Background sync** - Use `expo-background-fetch` or native WorkManager
3. **Offline map caching** - For driver navigation
4. **Push notifications** - For admin alerts
5. **Biometric auth** - SecureStore supports FaceID/TouchID