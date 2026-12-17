import { Prisma } from "@prisma/client";
import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { serializeListing } from "@/lib/serializers";
import { getAuthenticatedContext, ownsSellerAccount } from "@/lib/auth-server";
import {
  extractApiFields,
  isUuid,
  normalizeTemplateCode,
  parseOptionalInt,
  parseOptionalNumber,
  sanitizeCapturedFields,
} from "@/lib/template-helpers";

export async function OPTIONS() {
  return handleOptions();
}

export async function GET(request: NextRequest) {
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(error || "Unauthorized", status);
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const statusFilter = searchParams.get("status")?.trim() ?? "";
  const sellerAccountId = searchParams.get("seller_account_id")?.trim() ?? "";
  const templateId = searchParams.get("template_id")?.trim() ?? "";

  try {
    const where: Prisma.ListingWhereInput = {
      userId: ctx.user.id,
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(sellerAccountId ? { sellerAccountId } : {}),
      ...(templateId ? { templateId } : {}),
      ...(q
        ? {
            OR: [
              { productTitle: { contains: q, mode: "insensitive" } },
              { sku: { contains: q, mode: "insensitive" } },
              { flipkartListingId: { contains: q, mode: "insensitive" } },
              { templateCode: { contains: q, mode: "insensitive" } },
              { category: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const rows = await prisma.listing.findMany({
      where,
      include: {
        sellerAccount: {
          select: { id: true, accountName: true, sellerId: true },
        },
        template: {
          select: { id: true, templateCode: true, name: true },
        },
      },
      orderBy: { listedAt: "desc" },
    });

    return jsonOk({ listings: rows.map(serializeListing) });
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
    seller_account_id?: string | null;
    template_id?: string | null;
    template_code?: string;
    flipkart_listing_id?: string;
    sku?: string;
    product_title?: string;
    category?: string;
    mrp?: number | string | null;
    selling_price?: number | string | null;
    stock_qty?: number | string | null;
    status?: string;
    listing_url?: string;
    applied_fields?: unknown;
    notes?: string;
    increment_template_usage?: boolean;
  };

  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  const productTitle = body.product_title?.trim();
  if (!productTitle) {
    return jsonError("product_title is required.", 400);
  }

  const appliedFields = sanitizeCapturedFields(body.applied_fields);
  // The extension cannot name Seller Hub's unlabelled inputs, so fill gaps from the form.
  const captured = extractApiFields(appliedFields);
  const sku = body.sku?.trim() || String(captured.sku ?? "");
  const sellerAccountId = body.seller_account_id || null;
  if (body.status === "qc_pending") {
    // Sync finds a new product by account + SKU, so a pending item is useless without both.
    if (!sellerAccountId) {
      return jsonError("Select the Flipkart account this product was listed in.", 422, {
        code: "ACCOUNT_REQUIRED",
      });
    }
    if (!sku) {
      return jsonError("Seller SKU is required so Sync can find this product.", 422, {
        code: "SKU_REQUIRED",
      });
    }
  }

  let resolvedTemplateId: string | null = body.template_id || null;
  let resolvedTemplateCode = body.template_code?.trim()
    ? normalizeTemplateCode(body.template_code)
    : "";

  try {
    if (!(await ownsSellerAccount(ctx.user.id, sellerAccountId))) {
      return jsonError("Seller account not found.", 404);
    }
    if (sku && sellerAccountId) {
      const duplicate = await prisma.listing.findFirst({
        where: { userId: ctx.user.id, sellerAccountId, sku },
        select: { id: true },
      });
      if (duplicate) {
        return jsonError(`SKU "${sku}" is already in Listed Items for this account.`, 409);
      }
    }

    if (resolvedTemplateId || resolvedTemplateCode) {
      const lookupValue = resolvedTemplateId || resolvedTemplateCode;
      const normalized = normalizeTemplateCode(lookupValue);
      const tpl = await prisma.listingTemplate.findFirst({
        where: {
          userId: ctx.user.id,
          ...(isUuid(lookupValue)
            ? { OR: [{ id: lookupValue }, { templateCode: normalized }] }
            : { templateCode: normalized }),
        },
      });
      if (tpl) {
        resolvedTemplateId = tpl.id;
        resolvedTemplateCode = tpl.templateCode;
        if (body.increment_template_usage !== false) {
          await prisma.listingTemplate.update({
            where: { id: tpl.id },
            data: {
              usageCount: { increment: 1 },
              lastUsedAt: new Date(),
            },
          });
        }
      }
    }

    const validStatuses = ["listed", "active", "inactive", "draft", "qc_pending", "failed", "archived"];
    const listingStatus = validStatuses.includes(String(body.status))
      ? String(body.status)
      : "listed";

    const created = await prisma.listing.create({
      data: {
        userId: ctx.user.id,
        sellerAccountId,
        templateId: resolvedTemplateId,
        templateCode: resolvedTemplateCode,
        flipkartListingId: body.flipkart_listing_id?.trim() ?? "",
        sku,
        productTitle,
        category: body.category?.trim() ?? "",
        mrp: parseOptionalNumber(body.mrp) ?? parseOptionalNumber(captured.mrp),
        sellingPrice:
          parseOptionalNumber(body.selling_price) ?? parseOptionalNumber(captured.selling_price),
        stockQty: parseOptionalInt(body.stock_qty) ?? parseOptionalInt(captured.inventory),
        hsn: String(captured.hsn ?? ""),
        taxCode: String(captured.tax_code ?? ""),
        status: listingStatus,
        listingUrl: body.listing_url?.trim() ?? "",
        appliedFields: appliedFields as unknown as Prisma.InputJsonValue,
        notes: body.notes?.trim() ?? "",
      },
      include: {
        sellerAccount: {
          select: { id: true, accountName: true, sellerId: true },
        },
        template: {
          select: { id: true, templateCode: true, name: true },
        },
      },
    });

    return jsonOk({ listing: serializeListing(created) }, 201);
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to save listing.", 500);
  }
}
