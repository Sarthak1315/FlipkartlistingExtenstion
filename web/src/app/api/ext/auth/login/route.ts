import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import {
  isDatabaseConfigured,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeSellerAccount } from "@/lib/serializers";
import { ensureDefaultSuperAdmin } from "@/lib/super-admin";

export async function OPTIONS() {
  return handleOptions();
}

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) {
    return jsonError("DATABASE_URL is not configured on this server.", 503);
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
    return jsonError("User ID/email and password are required.", 400);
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
      return jsonError("This account is suspended. Contact Super Admin.", 403);
    }

    const { token, expiresAt } = signSessionToken({
      id: user.id,
      email: user.email,
    });

    const sellerAccounts = await prisma.sellerAccount.findMany({
      where: { userId: user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    });

    return jsonOk({
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        role: user.role,
      },
      session: {
        access_token: token,
        refresh_token: token,
        expires_at: expiresAt,
      },
      seller_accounts: sellerAccounts.map(serializeSellerAccount),
    });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Sign in failed.", 500);
  }
}
