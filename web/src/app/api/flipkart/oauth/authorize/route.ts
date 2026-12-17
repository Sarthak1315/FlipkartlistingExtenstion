import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { jsonError } from "@/lib/api-response";
import { getAuthenticatedContext } from "@/lib/auth-server";
import { buildAuthorizationUrl } from "@/lib/flipkart-api";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(error || "Unauthorized", status);
  }

  const { searchParams } = new URL(request.url);
  const accountId = searchParams.get("accountId")?.trim();
  if (!accountId) {
    return jsonError("accountId query parameter is required.", 400);
  }

  const account = await prisma.sellerAccount.findFirst({
    where: { id: accountId, userId: ctx.user.id },
  });
  if (!account) {
    return jsonError("Seller account not found.", 404);
  }
  if (!account.appId) {
    return jsonError("Application ID (client_id) is missing on this account.", 400);
  }

  const origin = new URL(request.url).origin;
  const redirectUri = `${origin}/api/flipkart/oauth/callback`;
  const state = randomBytes(16).toString("hex");

  const authorizeUrl = buildAuthorizationUrl({
    appId: account.appId,
    redirectUri,
    state,
    environment: account.environment,
  });

  const res = NextResponse.redirect(authorizeUrl);
  res.cookies.set(
    "fk_oauth_state",
    JSON.stringify({ state, accountId: account.id, userId: ctx.user.id }),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 600,
    }
  );
  return res;
}
