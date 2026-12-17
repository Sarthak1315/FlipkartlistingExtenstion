import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { serializeSellerAccount } from "@/lib/serializers";
import { getAuthenticatedContext } from "@/lib/supabase/server";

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

    const updates: Record<string, unknown> = {};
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
