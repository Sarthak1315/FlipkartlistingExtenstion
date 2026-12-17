import { NextResponse, type NextRequest } from "next/server";
import { handleOptions, jsonError } from "@/lib/api-response";
import {
  hashPassword,
  isDatabaseConfigured,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  signSessionToken,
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
  if (process.env.ALLOW_PUBLIC_SIGNUP !== "true") {
    return jsonError("Signup is closed. Ask the Super Admin to create an account for you.", 403);
  }

  let body: {
    email?: string;
    username?: string;
    password?: string;
    store_name?: string;
    full_name?: string;
  };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  const email = body.email?.trim().toLowerCase();
  const username = body.username?.trim() || null;
  const password = body.password ?? "";

  if (!email || !email.includes("@")) {
    return jsonError("Valid email address is required.", 400);
  }
  if (password.length < 6) {
    return jsonError("Password must be at least 6 characters.", 400);
  }

  try {
    await ensureDefaultSuperAdmin();

    const existing = await prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: email, mode: "insensitive" } },
          ...(username
            ? [{ username: { equals: username, mode: "insensitive" as const } }]
            : []),
        ],
      },
    });
    if (existing) {
      return jsonError("An account with this email or User ID already exists.", 409);
    }

    const user = await prisma.user.create({
      data: {
        email,
        username,
        passwordHash: hashPassword(password),
        fullName: body.full_name?.trim() ?? "",
        role: "user",
        isActive: true,
        ...(body.store_name?.trim()
          ? {
              sellerAccounts: {
                create: {
                  accountName: body.store_name.trim(),
                  storeEmail: email,
                  isDefault: true,
                },
              },
            }
          : {}),
      },
      select: { id: true, email: true, username: true, fullName: true, role: true },
    });

    const { token, expiresAt } = signSessionToken({
      id: user.id,
      email: user.email,
    });

    const res = NextResponse.json(
      {
        user,
        session: {
          access_token: token,
          refresh_token: token,
          expires_at: expiresAt,
        },
      },
      { status: 201 }
    );

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });

    return res;
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Failed to create account.",
      500
    );
  }
}
