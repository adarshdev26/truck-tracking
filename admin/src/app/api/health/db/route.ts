import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET() {
  try {
    await prisma.$queryRawUnsafe("SELECT 1");

    return NextResponse.json({
      success: true,
      database: "connected",
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        database: "disconnected",
        error: "Unable to connect to the database.",
      },
      { status: 503 }
    );
  }
}
