import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import {
  isDatabaseConfigured,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeSellerAccount } from "@/lib/serializers";

export async function OPTIONS() {
  return handleOptions();
}

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) {
    return jsonError("DATABASE_URL is not configured on this server.", 503);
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

    const sellerAccounts = await prisma.sellerAccount.findMany({
      where: { userId: user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    });

    return jsonOk({
      user: {
        id: user.id,
        email: user.email,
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
