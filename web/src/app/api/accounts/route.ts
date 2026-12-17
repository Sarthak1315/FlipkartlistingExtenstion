import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { getAuthenticatedContext } from "@/lib/auth-server";
import { encryptSecret } from "@/lib/crypto";
import { isPartnerOAuthEnabled, sanitizeListingDefaults } from "@/lib/flipkart-helpers";
import { prisma } from "@/lib/prisma";
import { serializeSellerAccount } from "@/lib/serializers";

export async function OPTIONS() {
  return handleOptions();
}

export async function GET(request: NextRequest) {
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(error || "Unauthorized", status);
  }

  try {
    const rows = await prisma.sellerAccount.findMany({
      where: { userId: ctx.user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    });
    return jsonOk({ accounts: rows.map(serializeSellerAccount) });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Database error.", 500);
  }
}

export async function POST(request: NextRequest) {
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(error || "Unauthorized", status);
  }

  let body: {
    account_name?: string;
    seller_id?: string;
    store_email?: string;
    marketplace?: string;
    auth_flow?: string;
    app_id?: string;
    app_secret?: string;
    listing_defaults?: unknown;
    is_default?: boolean;
    status?: "active" | "paused";
    notes?: string;
  };

  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  const accountName = body.account_name?.trim();
  if (!accountName) {
    return jsonError("account_name is required.", 400);
  }

  const isDefault = Boolean(body.is_default);

  try {
    if (isDefault) {
      await prisma.sellerAccount.updateMany({
        where: { userId: ctx.user.id },
        data: { isDefault: false },
      });
    }

    const created = await prisma.sellerAccount.create({
      data: {
        userId: ctx.user.id,
        accountName,
        sellerId: body.seller_id?.trim() ?? "",
        storeEmail: body.store_email?.trim() ?? "",
        marketplace: body.marketplace?.trim() || "flipkart_in",
        authFlow:
          body.auth_flow === "authorization_code" && isPartnerOAuthEnabled()
            ? "authorization_code"
            : "client_credentials",
        appId: body.app_id?.trim() ?? "",
        appSecretEnc: body.app_secret?.trim()
          ? encryptSecret(body.app_secret.trim())
          : "",
        listingDefaults: sanitizeListingDefaults(body.listing_defaults),
        isDefault,
        status: body.status === "paused" ? "paused" : "active",
        notes: body.notes?.trim() ?? "",
      },
    });

    return jsonOk({ account: serializeSellerAccount(created) }, 201);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to create account.", 500);
  }
}
