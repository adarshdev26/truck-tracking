import { NextRequest, NextResponse } from "next/server";
import { getTokenFromHeader, verifyToken } from "@/lib/auth/jwt";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

interface LocationRequest {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  speed?: number | null;
  heading?: number | null;
  timestamp: number;
}

function validateLocation(body: unknown): { valid: boolean; error?: string; data?: LocationRequest } {
  if (!body || typeof body !== "object") {
    return { valid: false, error: "Request body must be a JSON object" };
  }

  const b = body as Record<string, unknown>;

  if (typeof b.latitude !== "number" || !Number.isFinite(b.latitude)) {
    return { valid: false, error: "latitude is required and must be a number" };
  }
  if (typeof b.longitude !== "number" || !Number.isFinite(b.longitude)) {
    return { valid: false, error: "longitude is required and must be a number" };
  }
  if (typeof b.timestamp !== "number" || !Number.isFinite(b.timestamp) || b.timestamp <= 0) {
    return { valid: false, error: "timestamp is required and must be a positive number" };
  }

  const latitude = b.latitude;
  const longitude = b.longitude;

  if (latitude < -90 || latitude > 90) {
    return { valid: false, error: "latitude must be between -90 and 90" };
  }
  if (longitude < -180 || longitude > 180) {
    return { valid: false, error: "longitude must be between -180 and 180" };
  }

  let accuracy: number | null = null;
  if (b.accuracy !== undefined && b.accuracy !== null) {
    if (typeof b.accuracy !== "number" || !Number.isFinite(b.accuracy) || b.accuracy < 0) {
      return { valid: false, error: "accuracy must be a non-negative number" };
    }
    accuracy = b.accuracy;
  }

  let speed: number | null = null;
  if (b.speed !== undefined && b.speed !== null) {
    if (typeof b.speed !== "number" || !Number.isFinite(b.speed) || b.speed < 0) {
      return { valid: false, error: "speed must be a non-negative number" };
    }
    speed = b.speed;
  }

  let heading: number | null = null;
  if (b.heading !== undefined && b.heading !== null) {
    if (typeof b.heading !== "number" || !Number.isFinite(b.heading) || b.heading < 0 || b.heading > 360) {
      return { valid: false, error: "heading must be between 0 and 360" };
    }
    heading = b.heading;
  }

  return {
    valid: true,
    data: {
      latitude,
      longitude,
      accuracy,
      speed,
      heading,
      timestamp: b.timestamp,
    },
  };
}

export async function POST(request: NextRequest) {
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

    if (payload.role !== "DRIVER") {
      return NextResponse.json(
        { success: false, error: "Driver role required" },
        { status: 403 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      include: { driver: { include: { truck: true } } },
    });

    if (!user) {
      return NextResponse.json(
        { success: false, error: "User not found" },
        { status: 404 }
      );
    }

    if (!user.driver) {
      return NextResponse.json(
        { success: false, error: "No driver profile associated with this user" },
        { status: 404 }
      );
    }

    if (!user.driver.truckId) {
      return NextResponse.json(
        { success: false, error: "Driver has no assigned truck" },
        { status: 404 }
      );
    }

    const body = await request.json();
    const validation = validateLocation(body);

    if (!validation.valid || !validation.data) {
      return NextResponse.json(
        { success: false, error: validation.error },
        { status: 400 }
      );
    }

    const { latitude, longitude, accuracy, speed, heading, timestamp } = validation.data;

    const recordedAt = new Date(timestamp);

    const location = await prisma.locationHistory.create({
      data: {
        driverId: user.driver.id,
        truckId: user.driver.truckId,
        latitude,
        longitude,
        accuracy,
        speed,
        heading,
        recordedAt,
      },
      include: {
        driver: {
          include: {
            user: { select: { name: true } },
            truck: { select: { id: true, registrationNumber: true } },
          },
        },
        truck: { select: { id: true, registrationNumber: true } },
      },
    });

    return NextResponse.json({
      success: true,
      location: {
        id: location.id,
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy: location.accuracy,
        speed: location.speed,
        heading: location.heading,
        recordedAt: location.recordedAt.toISOString(),
        receivedAt: location.receivedAt.toISOString(),
        driver: {
          id: location.driver.id,
          name: location.driver.user.name,
        },
        truck: {
          id: location.truck?.id ?? user.driver.truckId!,
          registrationNumber: location.truck?.registrationNumber ?? user.driver.truck?.registrationNumber ?? "",
        },
      },
    });
  } catch (error) {
    console.error("[tracking/location] Error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}