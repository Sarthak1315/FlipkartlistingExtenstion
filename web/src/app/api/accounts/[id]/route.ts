import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { Prisma } from "@prisma/client";
import { getAuthenticatedContext } from "@/lib/auth-server";
import { encryptSecret } from "@/lib/crypto";
import { isPartnerOAuthEnabled, sanitizeListingDefaults } from "@/lib/flipkart-helpers";
import { prisma } from "@/lib/prisma";
import { serializeSellerAccount } from "@/lib/serializers";

export async function OPTIONS() {
  return handleOptions();
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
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

  try {
    const existing = await prisma.sellerAccount.findFirst({
      where: { id, userId: ctx.user.id },
    });
    if (!existing) {
      return jsonError("Seller account not found.", 404);
    }

    if (body.is_default === true) {
      await prisma.sellerAccount.updateMany({
        where: { userId: ctx.user.id },
        data: { isDefault: false },
      });
    }

    const updates: Prisma.SellerAccountUpdateInput = {};
    if (body.account_name !== undefined) {
      const trimmed = body.account_name.trim();
      if (!trimmed) return jsonError("account_name cannot be empty.", 400);
      updates.accountName = trimmed;
    }
    if (body.seller_id !== undefined) updates.sellerId = body.seller_id.trim();
    if (body.store_email !== undefined) updates.storeEmail = body.store_email.trim();
    if (body.marketplace !== undefined) {
      updates.marketplace = body.marketplace.trim() || "flipkart_in";
    }
    if (body.auth_flow !== undefined) {
      updates.authFlow =
        body.auth_flow === "authorization_code" && isPartnerOAuthEnabled()
          ? "authorization_code"
          : "client_credentials";
    }
    if (body.app_id !== undefined) updates.appId = body.app_id.trim();
    if (body.app_secret !== undefined && body.app_secret.trim() !== "") {
      updates.appSecretEnc = encryptSecret(body.app_secret.trim());
    }
    if (body.listing_defaults !== undefined) {
      updates.listingDefaults = sanitizeListingDefaults(body.listing_defaults);
    }
    // Tokens belong to the old keys. Keeping them would let calls go to the wrong seller.
    if (
      updates.appSecretEnc !== undefined ||
      (updates.appId !== undefined && updates.appId !== existing.appId) ||
      (updates.authFlow !== undefined && updates.authFlow !== existing.authFlow)
    ) {
      updates.accessTokenEnc = "";
      updates.refreshTokenEnc = "";
      updates.tokenExpiresAt = null;
      updates.refreshExpiresAt = null;
      updates.lastApiError = "";
    }
    if (body.is_default !== undefined) updates.isDefault = Boolean(body.is_default);
    if (body.status !== undefined) {
      updates.status = body.status === "paused" ? "paused" : "active";
    }
    if (body.notes !== undefined) updates.notes = body.notes.trim();

    const updated = await prisma.sellerAccount.update({
      where: { id: existing.id },
      data: updates,
    });

    return jsonOk({ account: serializeSellerAccount(updated) });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to update account.", 500);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(error || "Unauthorized", status);
  }

  try {
    await prisma.sellerAccount.deleteMany({
      where: { id, userId: ctx.user.id },
    });
    return jsonOk({ deleted: true, id });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to delete account.", 500);
  }
}
