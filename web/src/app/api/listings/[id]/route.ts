import { Prisma } from "@prisma/client";
import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { serializeListing } from "@/lib/serializers";
import { getAuthenticatedContext, ownsSellerAccount } from "@/lib/auth-server";
import { parseOptionalInt, parseOptionalNumber } from "@/lib/template-helpers";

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
    seller_account_id?: string | null;
    flipkart_listing_id?: string;
    sku?: string;
    product_title?: string;
    category?: string;
    mrp?: number | string | null;
    selling_price?: number | string | null;
    stock_qty?: number | string | null;
    status?: string;
    listing_url?: string;
    notes?: string;
  };

  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  try {
    const existing = await prisma.listing.findFirst({
      where: { id, userId: ctx.user.id },
    });
    if (!existing) {
      return jsonError("Listing not found.", 404);
    }
    if (!(await ownsSellerAccount(ctx.user.id, body.seller_account_id))) {
      return jsonError("Seller account not found.", 404);
    }
    if (existing.syncedFromApi && body.status !== undefined && body.status !== existing.status) {
      return jsonError(
        "This listing is live on Flipkart. Change its status through the Flipkart API instead.",
        409
      );
    }

    const updates: Prisma.ListingUpdateInput = {};
    if (body.seller_account_id !== undefined) {
      updates.sellerAccount = body.seller_account_id
        ? { connect: { id: body.seller_account_id } }
        : { disconnect: true };
    }
    if (body.flipkart_listing_id !== undefined) {
      updates.flipkartListingId = body.flipkart_listing_id.trim();
    }
    if (body.sku !== undefined) updates.sku = body.sku.trim();
    if (body.product_title !== undefined) {
      const trimmed = body.product_title.trim();
      if (!trimmed) return jsonError("product_title cannot be empty.", 400);
      updates.productTitle = trimmed;
    }
    if (body.category !== undefined) updates.category = body.category.trim();
    if (body.mrp !== undefined) updates.mrp = parseOptionalNumber(body.mrp);
    if (body.selling_price !== undefined) {
      updates.sellingPrice = parseOptionalNumber(body.selling_price);
    }
    if (body.stock_qty !== undefined) {
      updates.stockQty = parseOptionalInt(body.stock_qty);
    }
    if (body.status !== undefined) {
      const valid = ["listed", "active", "inactive", "draft", "qc_pending", "failed", "archived"];
      if (!valid.includes(body.status)) {
        return jsonError("Invalid status value.", 400);
      }
      updates.status = body.status;
    }
    if (body.listing_url !== undefined) updates.listingUrl = body.listing_url.trim();
    if (body.notes !== undefined) updates.notes = body.notes.trim();

    const updated = await prisma.listing.update({
      where: { id: existing.id },
      data: updates,
      include: {
        sellerAccount: {
          select: { id: true, accountName: true, sellerId: true },
        },
        template: {
          select: { id: true, templateCode: true, name: true },
        },
      },
    });

    return jsonOk({ listing: serializeListing(updated) });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to update listing.", 500);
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
    await prisma.listing.deleteMany({
      where: { id, userId: ctx.user.id },
    });
    return jsonOk({ deleted: true, id });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to delete listing.", 500);
  }
}
