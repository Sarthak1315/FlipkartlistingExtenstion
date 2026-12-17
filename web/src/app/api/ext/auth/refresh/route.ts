import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import {
  isDatabaseConfigured,
  signSessionToken,
  verifySessionToken,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function OPTIONS() {
  return handleOptions();
}

export async function POST(request: NextRequest) {
  if (!isDatabaseConfigured()) {
    return jsonError("DATABASE_URL is not configured on this server.", 503);
  }

  let body: { refresh_token?: string };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  const refreshToken = body.refresh_token?.trim();
  if (!refreshToken) {
    return jsonError("refresh_token is required.", 400);
  }

  const payload = verifySessionToken(refreshToken);
  if (!payload) {
    return jsonError("Invalid or expired refresh token.", 401);
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, email: true },
  });

  if (!user) {
    return jsonError("User account not found.", 401);
  }

  const { token, expiresAt } = signSessionToken({
    id: user.id,
    email: user.email,
  });

  return jsonOk({
    user,
    session: {
      access_token: token,
      refresh_token: token,
      expires_at: expiresAt,
    },
  });
}
