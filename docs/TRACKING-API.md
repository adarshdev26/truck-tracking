# Tracking API Specification

## Overview

REST API for GPS location tracking in the Truck Tracking Demo application.
Built with Next.js 16, Prisma 7.10.1, and Neon PostgreSQL.

Base URL: `/api/v1`

Authentication: JWT Bearer tokens issued by `/api/v1/auth/login`

---

## Authentication

### Login

**POST** `/api/v1/auth/login`

Request:
```json
{
  "username": "driver",
  "password": "driver123"
}
```

Response (200):
```json
{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "userId": "driver-demo",
    "username": "driver",
    "role": "DRIVER"
  }
}
```

### Authorization Header

All protected endpoints require:
```
Authorization: Bearer <token>
```

JWT Payload:
```json
{
  "userId": "string",
  "username": "string",
  "role": "ADMIN" | "DRIVER"
}
```

---

## GPS Location Submission

### Submit Location

**POST** `/api/v1/tracking/location`

**Authentication:** Required (DRIVER role only)

**Request Body:**
```json
{
  "latitude": 30.9010,
  "longitude": 77.0967,
  "accuracy": 8,
  "speed": 12.5,
  "heading": 180,
  "timestamp": 1796121000000
}
```

**Field Requirements:**
| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| latitude | number | Yes | -90 to 90 |
| longitude | number | Yes | -180 to 180 |
| accuracy | number | No | ≥ 0 (meters) |
| speed | number | No | ≥ 0 (m/s) |
| heading | number | No | 0 to 360 (degrees) |
| timestamp | number | Yes | Positive Unix milliseconds |

**Notes:**
- Speed is stored in metres per second (m/s) as received from native GPS
- Convert to km/h only for display purposes
- `timestamp` maps to Prisma `recordedAt` (when GPS fix was acquired)
- `receivedAt` is set automatically by database (when record is inserted)
- Driver identity and truck assignment are resolved from JWT — never accepted from client

**Success Response (200):**
```json
{
  "success": true,
  "location": {
    "id": "clx...",
    "latitude": 30.9010,
    "longitude": 77.0967,
    "accuracy": 8,
    "speed": 12.5,
    "heading": 180,
    "recordedAt": "2026-12-01T10:30:00.000Z",
    "receivedAt": "2026-12-01T10:30:02.000Z",
    "driver": {
      "id": "clx...",
      "name": "Alex Morgan"
    },
    "truck": {
      "id": "clx...",
      "registrationNumber": "TRK-4821"
    }
  }
}
```

**Error Responses:**

| Status | Condition |
|--------|-----------|
| 400 | Invalid GPS payload (missing fields, out of range, wrong types) |
| 401 | Missing, invalid, or expired JWT |
| 403 | Token role is not DRIVER |
| 404 | Authenticated user has no driver profile or no assigned truck |
| 500 | Unexpected server error |

---

## Latest Location Retrieval

### Get Latest Locations

**GET** `/api/v1/tracking/latest`

**Authentication:** Required (ADMIN role only)

**Response (200):**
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
- Returns latest location for each **active truck** with an **active driver**
- Uses `recordedAt` (GPS timestamp) to determine latest position
- `DISTINCT ON (truck.id)` ensures one record per truck
- Returns empty array if no locations exist

**Error Responses:**

| Status | Condition |
|--------|-----------|
| 401 | Missing, invalid, or expired JWT |
| 403 | Token role is not ADMIN |
| 500 | Unexpected server error |

---

## Demo Credentials

Configure in `.env`:
```
ADMIN_USERNAME=admin
ADMIN_PASSWORD=admin123
DRIVER_USERNAME=driver
DRIVER_PASSWORD=driver123
JWT_SECRET=your-secret-key
```

Seeded demo data:
- **Driver:** Alex Morgan (`driver@demo.local`)
- **Truck:** TRK-4821
- Driver is linked to truck in database

---

## Testing Checklist

### Driver Flow
1. POST `/api/v1/auth/login` with driver credentials → get token
2. POST `/api/v1/tracking/location` with driver token + valid GPS → 200, location saved
3. POST `/api/v1/tracking/location` with driver token + invalid coords → 400
4. POST `/api/v1/tracking/location` without token → 401
5. POST `/api/v1/tracking/location` with admin token → 403

### Admin Flow
1. POST `/api/v1/auth/login` with admin credentials → get token
2. GET `/api/v1/tracking/latest` with admin token → 200, locations returned
3. GET `/api/v1/tracking/latest` without token → 401
4. GET `/api/v1/tracking/latest` with driver token → 403

### Data Integrity
- Older `timestamp` submissions do not overwrite newer `recordedAt` in latest query
- Each truck appears at most once in `/latest` response
- Speed/heading stored as m/s and degrees, never defaulted to zero

---

## Implementation Notes

### Files
- `src/app/api/v1/tracking/location/route.ts` — GPS submission (DRIVER)
- `src/app/api/v1/tracking/latest/route.ts` — Latest locations (ADMIN)
- `src/lib/auth/jwt.ts` — JWT sign/verify utilities
- `src/lib/auth/accounts.ts` — Demo account lookup
- `prisma/schema.prisma` — LocationHistory, Driver, Truck models

### Database
- `LocationHistory` indexed on `driverId`, `truckId`, `recordedAt`
- `Driver.truckId` is unique (one truck per driver)
- `Truck.driver` is optional (truck may be unassigned)

### Future Laravel Compatibility
- RESTful JSON contracts
- Standard HTTP status codes
- No WebSocket dependencies
- Stateless JWT authentication