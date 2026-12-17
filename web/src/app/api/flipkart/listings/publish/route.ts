import { Prisma } from "@prisma/client";
import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { getAuthenticatedContext } from "@/lib/auth-server";
import {
  createFlipkartListing,
  updateFlipkartListing,
  updateFlipkartListingInventory,
  updateFlipkartListingPrice,
} from "@/lib/flipkart-api";
import { prisma } from "@/lib/prisma";
import { serializeListing } from "@/lib/serializers";
import { parseOptionalInt, parseOptionalNumber } from "@/lib/template-helpers";

export async function OPTIONS() {
  return handleOptions();
}

export async function POST(request: NextRequest) {
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(error || "Unauthorized", status);
  }

  let body: {
    seller_account_id?: string;
    template_id?: string | null;
    listing_db_id?: string | null;
    mode?: "create" | "update" | "price" | "inventory";
    sku?: string;
    product_id?: string;
    product_title?: string;
    category?: string;
    mrp?: number | string;
    selling_price?: number | string;
    inventory?: number | string;
    location_id?: string;
    hsn?: string;
    tax_code?: string;
    listing_status?: "ACTIVE" | "INACTIVE";
    fulfillment_profile?: "NON_FBF" | "FBF";
    dispatch_sla?: number | string;
    shipping_provider?: "FLIPKART" | "SELLER";
    procurement_type?: "REGULAR" | "EXPRESS" | "DOMESTIC";
    package_name?: string;
    length?: number | string;
    breadth?: number | string;
    height?: number | string;
    weight?: number | string;
  };

  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  const accountId = body.seller_account_id?.trim();
  const sku = body.sku?.trim();
  const mode = body.mode || "create";

  if (!accountId) {
    return jsonError("Please select a target Flipkart Seller Account.", 400);
  }
  if (!sku) {
    return jsonError("Seller SKU ID is required.", 400);
  }

  const account = await prisma.sellerAccount.findFirst({
    where: { id: accountId, userId: ctx.user.id },
  });
  if (!account) {
    return jsonError("Selected Seller Account not found.", 404);
  }

  const mrp = parseOptionalNumber(body.mrp) ?? 0;
  const sellingPrice = parseOptionalNumber(body.selling_price) ?? 0;
  const inventory = parseOptionalInt(body.inventory) ?? 0;
  const productId = body.product_id?.trim() ?? "";

  if ((mode === "create" || mode === "update") && !productId) {
    return jsonError("Flipkart Product ID (FSN) is required to create or update a listing.", 400);
  }

  try {
    let apiRes: { data: Record<string, unknown>; status: number };

    if (mode === "price") {
      apiRes = await updateFlipkartListingPrice(account, {
        sku,
        mrp,
        selling_price: sellingPrice,
      });
    } else if (mode === "inventory") {
      apiRes = await updateFlipkartListingInventory(account, {
        sku,
        inventory,
        location_id: body.location_id,
      });
    } else if (mode === "update") {
      apiRes = await updateFlipkartListing(account, {
        sku,
        product_id: productId,
        mrp,
        selling_price: sellingPrice,
        inventory,
        location_id: body.location_id,
        hsn: body.hsn?.trim(),
        tax_code: body.tax_code?.trim(),
        listing_status: body.listing_status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
        fulfillment_profile:
          body.fulfillment_profile === "FBF" ? "FBF" : "NON_FBF",
        dispatch_sla: parseOptionalInt(body.dispatch_sla) ?? 2,
        shipping_provider:
          body.shipping_provider === "SELLER" ? "SELLER" : "FLIPKART",
        procurement_type:
          body.procurement_type === "EXPRESS" || body.procurement_type === "DOMESTIC"
            ? body.procurement_type
            : "REGULAR",
        package_name: body.package_name?.trim(),
        length: parseOptionalNumber(body.length) ?? undefined,
        breadth: parseOptionalNumber(body.breadth) ?? undefined,
        height: parseOptionalNumber(body.height) ?? undefined,
        weight: parseOptionalNumber(body.weight) ?? undefined,
      });
    } else {
      apiRes = await createFlipkartListing(account, {
        sku,
        product_id: productId,
        mrp,
        selling_price: sellingPrice,
        inventory,
        location_id: body.location_id,
        hsn: body.hsn?.trim(),
        tax_code: body.tax_code?.trim(),
        listing_status: body.listing_status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
        fulfillment_profile:
          body.fulfillment_profile === "FBF" ? "FBF" : "NON_FBF",
        dispatch_sla: parseOptionalInt(body.dispatch_sla) ?? 2,
        shipping_provider:
          body.shipping_provider === "SELLER" ? "SELLER" : "FLIPKART",
        procurement_type:
          body.procurement_type === "EXPRESS" || body.procurement_type === "DOMESTIC"
            ? body.procurement_type
            : "REGULAR",
        package_name: body.package_name?.trim(),
        length: parseOptionalNumber(body.length) ?? undefined,
        breadth: parseOptionalNumber(body.breadth) ?? undefined,
        height: parseOptionalNumber(body.height) ?? undefined,
        weight: parseOptionalNumber(body.weight) ?? undefined,
      });
    }

    // Check Flipkart per-SKU error map if present in response
    const skuResult = apiRes.data?.[sku] as Record<string, unknown> | undefined;
    if (
      skuResult &&
      typeof skuResult === "object" &&
      String(skuResult.status || "").toUpperCase() === "FAILURE"
    ) {
      return jsonError(
        `Flipkart rejected SKU "${sku}": ${JSON.stringify(skuResult.errors || skuResult)}`,
        400,
        { flipkartResponse: apiRes.data }
      );
    }

    let resolvedTemplateId: string | null = null;
    let resolvedTemplateCode = "";
    if (body.template_id) {
      const tpl = await prisma.listingTemplate.findFirst({
        where: { id: body.template_id, userId: ctx.user.id },
      });
      if (tpl) {
        resolvedTemplateId = tpl.id;
        resolvedTemplateCode = tpl.templateCode;
        await prisma.listingTemplate.update({
          where: { id: tpl.id },
          data: { usageCount: { increment: 1 }, lastUsedAt: new Date() },
        });
      }
    }

    const existing = body.listing_db_id
      ? await prisma.listing.findFirst({
          where: { id: body.listing_db_id, userId: ctx.user.id },
        })
      : await prisma.listing.findFirst({
          where: {
            userId: ctx.user.id,
            sellerAccountId: account.id,
            sku,
          },
        });

    const dbStatus = body.listing_status === "INACTIVE" ? "inactive" : "active";
    const title =
      body.product_title?.trim() ||
      existing?.productTitle ||
      `${sku}${productId ? ` (${productId})` : ""}`;

    const packageDetails =
      body.length && body.breadth && body.height && body.weight
        ? {
            name: body.package_name?.trim() || sku,
            dimensions: {
              length: Number(body.length),
              breadth: Number(body.breadth),
              height: Number(body.height),
            },
            weight: Number(body.weight),
          }
        : {};

    const saved = existing
      ? await prisma.listing.update({
          where: { id: existing.id },
          data: {
            sellerAccountId: account.id,
            ...(resolvedTemplateId
              ? {
                  templateId: resolvedTemplateId,
                  templateCode: resolvedTemplateCode,
                }
              : {}),
            ...(productId ? { flipkartListingId: productId } : {}),
            productTitle: title,
            ...(body.category ? { category: body.category.trim() } : {}),
            ...(mode !== "inventory" ? { mrp, sellingPrice } : {}),
            ...(mode !== "price" ? { stockQty: inventory } : {}),
            ...(body.hsn !== undefined ? { hsn: body.hsn.trim() } : {}),
            ...(body.tax_code !== undefined ? { taxCode: body.tax_code.trim() } : {}),
            ...(body.fulfillment_profile
              ? { fulfillmentProfile: body.fulfillment_profile }
              : {}),
            ...(body.dispatch_sla !== undefined
              ? { dispatchSla: parseOptionalInt(body.dispatch_sla) }
              : {}),
            ...(body.shipping_provider
              ? { shippingProvider: body.shipping_provider }
              : {}),
            ...(body.procurement_type
              ? { procurementType: body.procurement_type }
              : {}),
            ...(body.location_id ? { locationId: body.location_id.trim() } : {}),
            ...(Object.keys(packageDetails).length
              ? { packageDetails: packageDetails as unknown as Prisma.InputJsonValue }
              : {}),
            apiRaw: apiRes.data as unknown as Prisma.InputJsonValue,
            syncedFromApi: true,
            ...(mode === "create" || mode === "update" ? { status: dbStatus } : {}),
          },
          include: {
            sellerAccount: {
              select: { id: true, accountName: true, sellerId: true },
            },
            template: {
              select: { id: true, templateCode: true, name: true },
            },
          },
        })
      : await prisma.listing.create({
          data: {
            userId: ctx.user.id,
            sellerAccountId: account.id,
            templateId: resolvedTemplateId,
            templateCode: resolvedTemplateCode,
            flipkartListingId: productId,
            sku,
            productTitle: title,
            category: body.category?.trim() ?? "",
            mrp,
            sellingPrice,
            stockQty: inventory,
            hsn: body.hsn?.trim() ?? "",
            taxCode: body.tax_code?.trim() ?? "",
            fulfillmentProfile: body.fulfillment_profile || "NON_FBF",
            dispatchSla: parseOptionalInt(body.dispatch_sla) ?? 2,
            shippingProvider: body.shipping_provider || "FLIPKART",
            procurementType: body.procurement_type || "REGULAR",
            locationId: body.location_id?.trim() || "WH",
            packageDetails: packageDetails as unknown as Prisma.InputJsonValue,
            apiRaw: apiRes.data as unknown as Prisma.InputJsonValue,
            syncedFromApi: true,
            status: dbStatus,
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

    return jsonOk({
      ok: true,
      flipkartResponse: apiRes.data,
      listing: serializeListing(saved),
    });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "Flipkart Listing API call failed.",
      400
    );
  }
}
