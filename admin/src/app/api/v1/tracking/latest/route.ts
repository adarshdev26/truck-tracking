import { NextRequest, NextResponse } from "next/server";
import { getTokenFromHeader, verifyToken } from "@/lib/auth/jwt";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";

export const runtime = "nodejs";

interface LatestLocationRow {
  truck_id: string;
  truck_registration_number: string;
  driver_id: string;
  driver_name: string;
  location_id: string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  speed: number | null;
  heading: number | null;
  recorded_at: Date;
  received_at: Date;
}

export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get("authorization");
    const token = getTokenFromHeader(authHeader);

    if (!token) {
      return NextResponse.json(
        { success: false, error: "Missing or invalid Authorization header" },
        { status: 401 }
      );
    }

    let payload;
    try {
      payload = await verifyToken(token);
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid or expired token" },
        { status: 401 }
      );
    }

    if (payload.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, error: "Admin role required" },
        { status: 403 }
      );
    }

    const latestLocations = await prisma.$queryRaw<LatestLocationRow[]>(Prisma.sql`
      SELECT DISTINCT ON (t.id)
        t.id as truck_id,
        t."registrationNumber" as truck_registration_number,
        d.id as driver_id,
        u.name as driver_name,
        lh.id as location_id,
        lh.latitude,
        lh.longitude,
        lh.accuracy,
        lh.speed,
        lh.heading,
        lh."recordedAt" as recorded_at,
        lh."receivedAt" as received_at
      FROM "Truck" t
      JOIN "Driver" d ON d."truckId" = t.id AND d.status = 'ACTIVE'
      JOIN "User" u ON u.id = d."userId"
      JOIN "LocationHistory" lh ON lh."driverId" = d.id
      WHERE t.status = 'ACTIVE'
      ORDER BY t.id, lh."recordedAt" DESC
    `);

    const locations = latestLocations.map((row) => ({
      truck: {
        id: row.truck_id,
        registrationNumber: row.truck_registration_number,
      },
      driver: {
        id: row.driver_id,
        name: row.driver_name,
      },
      location: {
        latitude: row.latitude,
        longitude: row.longitude,
        accuracy: row.accuracy,
        speed: row.speed,
        heading: row.heading,
        recordedAt: row.recorded_at.toISOString(),
        receivedAt: row.received_at.toISOString(),
      },
    }));

    return NextResponse.json({
      success: true,
      locations,
    });
  } catch (error) {
    console.error("[tracking/latest] Error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}