import { Prisma } from "@prisma/client";
import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { getAuthenticatedContext } from "@/lib/auth-server";
import {
  fetchFlipkartListingsBySkus,
  searchFlipkartListings,
  type FlipkartListingItem,
} from "@/lib/flipkart-api";
import { prisma } from "@/lib/prisma";
import { serializeListing, serializeSellerAccount } from "@/lib/serializers";

export async function OPTIONS() {
  return handleOptions();
}

function mapFlipkartStatus(listingStatus?: string): string {
  const s = (listingStatus || "").toUpperCase();
  if (s === "ACTIVE") return "active";
  if (s === "INACTIVE") return "inactive";
  return "listed";
}

function normalizeFlipkartItem(skuKey: string, item: FlipkartListingItem) {
  const sku = (item.sku || skuKey || "").trim();
  const fsn = (item.product_id || "").trim();
  const listingId = (item.listing_id || "").trim();
  const mrp = item.price?.mrp ?? null;
  const sellingPrice = item.price?.selling_price ?? null;
  const firstLoc = Array.isArray(item.locations) ? item.locations[0] : undefined;
  const totalStock = Array.isArray(item.locations)
    ? item.locations.reduce((sum, loc) => sum + Number(loc.inventory ?? 0), 0)
    : null;
  const title =
    (item.product_title || item.title || "").trim() ||
    (sku ? `${sku}${fsn ? ` (${fsn})` : ""}` : fsn || "Flipkart Listing");

  return {
    sku,
    fsn,
    listingId,
    productTitle: title,
    category: (item.vertical || item.category || "").trim(),
    mrp,
    sellingPrice,
    stockQty: totalStock,
    hsn: (item.tax?.hsn || "").trim(),
    taxCode: (item.tax?.tax_code || "").trim(),
    fulfillmentProfile: (item.fulfillment_profile || "NON_FBF").trim(),
    dispatchSla: item.fulfillment?.dispatch_sla ?? null,
    shippingProvider: (item.fulfillment?.shipping_provider || "FLIPKART").trim(),
    procurementType: (item.fulfillment?.procurement_type || "REGULAR").trim(),
    locationId: (firstLoc?.id || "WH").trim(),
    packageDetails: Array.isArray(item.packages) && item.packages[0] ? item.packages[0] : {},
    status: mapFlipkartStatus(item.listing_status),
    raw: item,
  };
}

export async function POST(request: NextRequest) {
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(error || "Unauthorized", status);
  }

  let body: {
    seller_account_id?: string;
    skus?: string;
    listing_status?: "ACTIVE" | "INACTIVE";
  };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  const accountId = body.seller_account_id?.trim();
  if (!accountId) {
    return jsonError("seller_account_id is required.", 400);
  }

  const account = await prisma.sellerAccount.findFirst({
    where: { id: accountId, userId: ctx.user.id },
  });
  if (!account) {
    return jsonError("Seller account not found.", 404);
  }

  try {
    const entries: Array<{ skuKey: string; item: FlipkartListingItem }> = [];
    let unavailable: string[] = [];
    let invalid: string[] = [];

    if (body.skus && body.skus.trim()) {
      const skuList = body.skus
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetchFlipkartListingsBySkus(account, skuList);
      unavailable = res.data.unavailable ?? [];
      invalid = res.data.invalid ?? [];
      for (const [k, v] of Object.entries(res.data.available ?? {})) {
        entries.push({ skuKey: k, item: v });
      }
    } else {
      let pageId: string | null = null;
      let batchNo = 0;
      for (let page = 0; page < 5; page += 1) {
        const res = await searchFlipkartListings(account, {
          listingStatus: body.listing_status,
          pageId,
          batchNo,
        });
        const data = res.data;
        if (data.available && typeof data.available === "object") {
          for (const [k, v] of Object.entries(data.available)) {
            entries.push({ skuKey: k, item: v });
          }
        }
        const list = Array.isArray(data.listings)
          ? data.listings
          : Array.isArray(data.products)
            ? data.products
            : [];
        for (const item of list) {
          entries.push({ skuKey: item.sku || item.product_id || "", item });
        }
        if (data.has_more && data.next_page_id) {
          pageId = data.next_page_id;
          batchNo += 1;
        } else {
          break;
        }
      }
    }

    const upsertedIds: string[] = [];
    for (const entry of entries) {
      const norm = normalizeFlipkartItem(entry.skuKey, entry.item);
      if (!norm.sku && !norm.fsn) continue;

      const existing = await prisma.listing.findFirst({
        where: {
          userId: ctx.user.id,
          sellerAccountId: account.id,
          ...(norm.sku
            ? { sku: norm.sku }
            : { flipkartListingId: norm.fsn }),
        },
      });

      if (existing) {
        const updated = await prisma.listing.update({
          where: { id: existing.id },
          data: {
            flipkartListingId: norm.fsn || existing.flipkartListingId,
            listingId: norm.listingId || existing.listingId,
            productTitle: norm.productTitle,
            category: norm.category || existing.category,
            mrp: norm.mrp,
            sellingPrice: norm.sellingPrice,
            stockQty: norm.stockQty,
            hsn: norm.hsn,
            taxCode: norm.taxCode,
            fulfillmentProfile: norm.fulfillmentProfile,
            dispatchSla: norm.dispatchSla,
            shippingProvider: norm.shippingProvider,
            procurementType: norm.procurementType,
            locationId: norm.locationId,
            packageDetails: norm.packageDetails as unknown as Prisma.InputJsonValue,
            apiRaw: norm.raw as unknown as Prisma.InputJsonValue,
            syncedFromApi: true,
            status: norm.status,
          },
        });
        upsertedIds.push(updated.id);
      } else {
        const created = await prisma.listing.create({
          data: {
            userId: ctx.user.id,
            sellerAccountId: account.id,
            flipkartListingId: norm.fsn,
            listingId: norm.listingId,
            sku: norm.sku,
            productTitle: norm.productTitle,
            category: norm.category,
            mrp: norm.mrp,
            sellingPrice: norm.sellingPrice,
            stockQty: norm.stockQty,
            hsn: norm.hsn,
            taxCode: norm.taxCode,
            fulfillmentProfile: norm.fulfillmentProfile,
            dispatchSla: norm.dispatchSla,
            shippingProvider: norm.shippingProvider,
            procurementType: norm.procurementType,
            locationId: norm.locationId,
            packageDetails: norm.packageDetails as unknown as Prisma.InputJsonValue,
            apiRaw: norm.raw as unknown as Prisma.InputJsonValue,
            syncedFromApi: true,
            status: norm.status,
          },
        });
        upsertedIds.push(created.id);
      }
    }

    const updatedAccount = await prisma.sellerAccount.update({
      where: { id: account.id },
      data: { lastSyncedAt: new Date(), lastApiError: "" },
    });

    const syncedListings = await prisma.listing.findMany({
      where: { userId: ctx.user.id },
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

    return jsonOk({
      syncedCount: upsertedIds.length,
      unavailable,
      invalid,
      account: serializeSellerAccount(updatedAccount),
      listings: syncedListings.map(serializeListing),
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to sync listings from Flipkart.";
    await prisma.sellerAccount.update({
      where: { id: account.id },
      data: { lastApiError: msg },
    });
    return jsonError(msg, 400);
  }
}
