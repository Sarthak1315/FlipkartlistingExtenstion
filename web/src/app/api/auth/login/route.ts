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
import { ensureDefaultSuperAdmin } from "@/lib/super-admin";

export async function OPTIONS() {
  return handleOptions();
}

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) {
    return jsonError("DATABASE_URL is not configured.", 503);
  }

  let body: { identifier?: string; email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  const identifier = (body.identifier ?? body.email ?? "").trim();
  const password = body.password ?? "";

  if (!identifier || !password) {
    return jsonError("Email/User ID and password are required.", 400);
  }

  try {
    await ensureDefaultSuperAdmin();

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: identifier, mode: "insensitive" } },
          { username: { equals: identifier, mode: "insensitive" } },
        ],
      },
    });

    if (!user || !verifyPassword(password, user.passwordHash)) {
      return jsonError("Invalid User ID/email or password.", 401);
    }

    if (!user.isActive) {
      return jsonError("This account has been suspended by Super Admin.", 403);
    }

    const { token, expiresAt } = signSessionToken({
      id: user.id,
      email: user.email,
    });

    const res = NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        fullName: user.fullName,
        role: user.role,
      },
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
