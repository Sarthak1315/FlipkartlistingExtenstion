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

export async function OPTIONS() {
  return handleOptions();
}

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) {
    return jsonError("DATABASE_URL is not configured.", 503);
  }

  let body: {
    email?: string;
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
  const password = body.password ?? "";

  if (!email || !email.includes("@")) {
    return jsonError("Valid email address is required.", 400);
  }
  if (password.length < 6) {
    return jsonError("Password must be at least 6 characters.", 400);
  }

  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return jsonError("An account with this email already exists.", 409);
    }

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: hashPassword(password),
        fullName: body.full_name?.trim() ?? "",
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
      select: { id: true, email: true, fullName: true },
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
