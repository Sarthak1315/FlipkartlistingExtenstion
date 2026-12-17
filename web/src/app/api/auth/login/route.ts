import { NextResponse, type NextRequest } from "next/server";
import { handleOptions, jsonError } from "@/lib/api-response";
import {
  isDatabaseConfigured,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function OPTIONS() {
  return handleOptions();
}

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) {
    return jsonError("DATABASE_URL is not configured.", 503);
  }

  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  const email = body.email?.trim().toLowerCase();
  const password = body.password ?? "";

  if (!email || !password) {
    return jsonError("Email and password are required.", 400);
  }

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return jsonError("Invalid email or password.", 401);
    }

    const { token, expiresAt } = signSessionToken({
      id: user.id,
      email: user.email,
    });

    const res = NextResponse.json({
      user: { id: user.id, email: user.email, fullName: user.fullName },
      session: {
        access_token: token,
        refresh_token: token,
        expires_at: expiresAt,
      },
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });

    return res;
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Sign in failed.", 500);
  }
}
