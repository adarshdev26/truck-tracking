import { NextRequest, NextResponse } from "next/server";
import { findAccount } from "@/lib/auth/accounts";
import { signToken } from "@/lib/auth/jwt";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { username, password } = body;
    console.log("Receved login request:", {username, password})

    if (!username || !password) {
      return NextResponse.json(
        { success: false, error: "Username and password are required" },
        { status: 400 }
      );
    }

    const account = findAccount(username, password);

    if (!account) {
      return NextResponse.json(
        { success: false, error: "Invalid credentials" },
        { status: 401 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email: account.email },
    });

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Server configuration error: user not found" },
        { status: 500 }
      );
    }

    if (user.role !== account.role) {
      return NextResponse.json(
        { success: false, error: "Server configuration error: user role mismatch" },
        { status: 500 }
      );
    }

    if (account.role === "DRIVER") {
      const driver = await prisma.driver.findUnique({
        where: { userId: user.id },
      });

      if (!driver) {
        return NextResponse.json(
          { success: false, error: "Server configuration error: driver profile not found" },
          { status: 500 }
        );
      }
    }

    const token = await signToken({
      userId: user.id,
      username: account.username,
      role: account.role,
    });

    return NextResponse.json({
      success: true,
      token,
      user: {
        userId: user.id,
        username: account.username,
        role: account.role,
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}