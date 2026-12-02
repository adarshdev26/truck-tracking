# Admin Fleet Dashboard

This document describes the admin dashboard for the Truck Tracking Demo application.

## Overview

The admin dashboard provides a real-time fleet management interface with:
- Admin authentication (JWT-based)
- Live truck tracking on an interactive map
- Vehicle details panel with GPS data
- Fleet summary statistics
- Responsive design for desktop, tablet, and mobile

## Architecture

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│  Admin Dashboard│────▶│  Admin Backend   │────▶│  Neon PostgreSQL│
│  (Next.js/React)│     │  (Next.js API)   │     │  (Prisma ORM)   │
└─────────────────┘     └──────────────────┘     └─────────────────┘
        │                       │                        │
        │ 1. POST /auth/login   │                        │
        │◀── JWT token ─────────│                        │
        │                       │                        │
        │ 2. GET /tracking/     │                        │
        │    latest (polling)   │                        │
        │◀── Truck locations ───│                        │
```

## Admin Login

### Credentials

Configure in `.env`:
```env
ADMIN_USERNAME=admin
ADMIN_PASSWORD=admin123
JWT_SECRET=your-secret-key
```

### Flow

1. Admin navigates to `/login`
2. Enters username/password
3. Client calls `POST /api/v1/auth/login`
4. Backend validates against `ADMIN_USERNAME`/`ADMIN_PASSWORD` in `.env`
5. Returns JWT with `role: "ADMIN"`
6. Client stores JWT in `localStorage` (token + user object)
7. Client verifies role is ADMIN (rejects DRIVER tokens)
8. Redirects to `/dashboard`

### Session Management

- JWT stored in `localStorage` (keys: `admin_auth_token`, `admin_auth_user`)
- Token expires in 24 hours (configured in backend)
- On expiry (401 response), user is redirected to login
- Logout clears localStorage and redirects to login

### Route Protection

All `/dashboard/*` routes are protected client-side:
- `AuthProvider` wraps the app and restores session from localStorage
- `DashboardLayout` checks `isAuthenticated` and `isAdmin`
- Unauthenticated users redirected to `/login`
- Loading state shown during session restoration

## Map Implementation

### Technology

- **Leaflet** with **React-Leaflet** for React integration
- **OpenStreetMap** tiles (free, no API key required)
- Custom truck marker SVGs for vehicle positions

### Component: `FleetMap`

Location: `src/components/map/FleetMap.tsx`

Features:
- Displays all active trucks from `/api/v1/tracking/latest`
- Truck markers with popups showing registration number and driver name
- Selected truck highlighted with different marker style
- Fit bounds for multiple trucks, center on single truck
- Empty state when no GPS data exists
- Client-side only rendering (Next.js `use client`)

### Marker Assets

- `/public/assets/truck-marker.svg` - Default truck marker
- `/public/assets/truck-marker-selected.svg` - Highlighted marker

### Leaflet CSS Fix

Default marker icons are configured to use unpkg CDN to avoid webpack issues:

```typescript
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});
```

## API Integration

### Endpoint: `GET /api/v1/tracking/latest`

**Authentication:** Required (ADMIN role only)

**Response:**
```json
{
  "success": true,
  "locations": [
    {
      "truck": {
        "id": "clx...",
        "registrationNumber": "TRK-4821"
      },
      "driver": {
        "id": "clx...",
        "name": "Alex Morgan"
      },
      "location": {
        "latitude": 30.9010,
        "longitude": 77.0967,
        "accuracy": 8,
        "speed": 12.5,
        "heading": 180,
        "recordedAt": "2026-12-01T10:30:00.000Z",
        "receivedAt": "2026-12-01T10:30:02.000Z"
      }
    }
  ]
}
```

**Query Logic:**
- Returns latest location for each active truck with an active driver
- Uses `recordedAt` (GPS timestamp) to determine latest position
- `DISTINCT ON (truck.id)` ensures one record per truck
- Returns empty array if no locations exist

### Client Integration

Hook: `useLiveTracking` (`src/hooks/useLiveTracking.ts`)

```typescript
const {
  trucks,           // Array of TruckLocation
  isLoading,        // Initial load state
  error,            // Error message if any
  lastRefresh,      // Date of last successful fetch
  refresh,          // Manual refresh function
  totalTrucks,      // Count of all trucks
  trackingTrucks,   // Count with live GPS
  noLocationTrucks, // Count with stale/missing GPS
} = useLiveTracking({ token });
```

## Polling Implementation

### Configuration

- **Interval:** 4 seconds (`POLLING_INTERVAL_MS = 4000`)
- **Location:** `src/hooks/useLiveTracking.ts` (single configurable constant)
- **Freshness Threshold:** 60 seconds (`FRESHNESS_THRESHOLD_MS = 60000`)

### Behavior

1. Initial fetch on component mount
2. Poll every 4 seconds using `setInterval`
3. Avoid overlapping requests with `isFetchingRef` flag
4. Clean up interval on unmount
5. Handle errors without crashing (show error state, continue polling)
6. Show last successful refresh timestamp

### Error Handling

- Network errors: Show error banner, continue polling
- 401 Unauthorized: Show "Session expired" error, stop polling
- Other API errors: Show error message, continue polling
- Empty state: Show "No GPS data available" on map

## Tracking Status Calculation

### Thresholds (Configurable in One Place)

| Status | Condition | Threshold |
|--------|-----------|-----------|
| **Live** | GPS fix is recent | ≤ 60 seconds |
| **Stale** | GPS fix is old | > 60 seconds |
| **No Location** | No GPS record exists | N/A |

### Implementation

Location: `src/components/dashboard/VehicleDetailsPanel.tsx`

```typescript
const FRESHNESS_THRESHOLD_MS = 60000; // 1 minute

function getTrackingStatus(recordedAt: string): "live" | "stale" | "none" {
  const recordedTime = new Date(recordedAt).getTime();
  const now = Date.now();
  const diff = now - recordedTime;

  if (diff <= FRESHNESS_THRESHOLD_MS) return "live";
  return "stale";
}
```

### Display

- **Live:** Green badge "Live"
- **Stale:** Amber badge "Stale"
- **No Location:** Gray badge "No Location" (when no trucks returned)

## Vehicle Details Panel

### Component: `VehicleDetailsPanel`

Location: `src/components/dashboard/VehicleDetailsPanel.tsx`

### Displayed Fields

| Field | Source | Format |
|-------|--------|--------|
| Registration Number | `truck.registrationNumber` | As-is |
| Driver | `driver.name` | As-is |
| Latitude | `location.latitude` | 6 decimal places |
| Longitude | `location.longitude` | 6 decimal places |
| Speed | `location.speed` (m/s) | Converted to km/h |
| Heading | `location.heading` | Degrees |
| GPS Accuracy | `location.accuracy` | Meters (±X.X m) |
| GPS Time | `location.recordedAt` | HH:mm:ss |
| Server Received | `location.receivedAt` | yyyy-MM-dd HH:mm:ss |

### Speed Conversion

Backend stores speed in **metres per second (m/s)** as received from native GPS.
Frontend converts to **km/h** for display only:

```typescript
function formatSpeed(speedMps: number | null): string {
  if (speedMps === null || speedMps === undefined) return "—";
  const kmh = speedMps * 3.6;
  return `${kmh.toFixed(1)} km/h`;
}
```

## Responsive UI

### Breakpoints

- **Mobile:** < 640px (sidebar collapses to drawer)
- **Tablet:** 640px - 1024px (sidebar collapsible)
- **Desktop:** > 1024px (sidebar always visible)

### Layout

- **Sidebar:** Fixed 256px width on desktop, slide-over drawer on mobile
- **Header:** Sticky, shows date/time and admin account
- **Summary Cards:** 1 column mobile, 3 columns desktop
- **Map + Details:** Stacked on mobile/tablet, side-by-side (2/3 + 1/3) on desktop

### Mobile Optimizations

- Hamburger menu to toggle sidebar
- Touch-friendly tap targets
- Map height fixed at 384px (96 units)
- Panel content scrollable

## Local Development Commands

### Prerequisites

1. Node.js 20+
2. Valid Neon PostgreSQL database
3. Admin `.env` configured with:
   - `DATABASE_URL`
   - `DIRECT_URL`
   - `ADMIN_USERNAME`
   - `ADMIN_PASSWORD`
   - `JWT_SECRET`

### Setup

```bash
cd admin
npm install
npx prisma generate
npm run db:seed  # Creates demo driver, truck, and link
```

### Run Development Server

```bash
npm run dev
# Runs on http://localhost:3000
```

### Access Dashboard

1. Open http://localhost:3000
2. Redirects to `/login`
3. Login with demo credentials: `admin` / `admin123`
4. Access dashboard at `/dashboard`

### Run TypeScript Check

```bash
npx tsc --noEmit
```

### Run ESLint

```bash
npm run lint
```

### Production Build

```bash
npm run build
npm run start
```

## File Structure

```
admin/
├── src/
│   ├── app/
│   │   ├── api/v1/
│   │   │   ├── auth/
│   │   │   │   ├── login/route.ts
│   │   │   │   ├── me/route.ts
│   │   │   │   └── logout/route.ts
│   │   │   └── tracking/
│   │   │       └── latest/route.ts
│   │   ├── dashboard/
│   │   │   ├── page.tsx           # Overview dashboard
│   │   │   ├── tracking/page.tsx  # Live tracking
│   │   │   └── vehicles/page.tsx  # Placeholder
│   │   ├── login/page.tsx         # Login page
│   │   ├── layout.tsx             # Root layout + AuthProvider
│   │   └── page.tsx               # Home redirect
│   ├── components/
│   │   ├── dashboard/
│   │   │   ├── DashboardLayout.tsx
│   │   │   ├── SummaryCards.tsx
│   │   │   └── VehicleDetailsPanel.tsx
│   │   └── map/
│   │       └── FleetMap.tsx
│   ├── hooks/
│   │   └── useLiveTracking.ts
│   ├── lib/
│   │   └── auth/
│   │       ├── client.ts          # Client-side auth context
│   │       ├── accounts.ts        # Demo account lookup
│   │       └── jwt.ts             # JWT utilities
│   └── globals.css
├── public/
│   └── assets/
│       ├── truck-marker.svg
│       └── truck-marker-selected.svg
├── prisma/
│   ├── schema.prisma
│   └── seed.ts
├── package.json
├── tsconfig.json
├── next.config.ts
└── .env.example
```

## Dependencies Added

- `leaflet` - Map rendering
- `react-leaflet` - React bindings for Leaflet
- `@types/leaflet` - TypeScript definitions
- `date-fns` - Date formatting

## Future Enhancements

1. **WebSocket Integration** - Replace polling with real-time updates
2. **Route History** - Display truck movement paths
3. **Geofencing** - Alert on boundary violations
4. **Vehicle Management CRUD** - Full vehicle/driver management
5. **Export/Reports** - GPS data export and reporting
6. **Mobile PWA** - Installable dashboard for mobile admins
7. **Token Refresh** - Automatic JWT refresh before expiry

## Security Notes

- JWT stored in localStorage (not httpOnly cookie due to demo simplicity)
- For production: Use httpOnly cookies with CSRF protection
- HTTPS required for production
- Admin credentials should use strong passwords
- JWT_SECRET must be cryptographically secure
- CORS configured for API access

## Troubleshooting

### Map Not Loading

- Check browser console for Leaflet CSS errors
- Verify `leaflet/dist/leaflet.css` is imported in `FleetMap.tsx`
- Ensure marker icon URLs are accessible (unpkg CDN)

### Polling Not Working

- Verify JWT token in localStorage
- Check Network tab for 401/403 responses
- Ensure backend is running and accessible

### Authentication Issues

- Clear localStorage and re-login
- Verify `ADMIN_USERNAME`/`ADMIN_PASSWORD` in `.env`
- Check JWT_SECRET matches between login and token verification

### No Trucks Showing

- Run `npm run db:seed` to create demo data
- Verify driver is ACTIVE and linked to ACTIVE truck
- Check driver has location history in database