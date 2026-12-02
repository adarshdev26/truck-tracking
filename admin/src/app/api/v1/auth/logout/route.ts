import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST() {
  return NextResponse.json({
    success: true,
    message: "Logged out successfully. Note: JWT is stateless - client must discard the token.",
  });
}