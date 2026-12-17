import { Prisma, type Listing } from "@prisma/client";
import { mapDetailsToListing, type FlipkartListingDetails } from "./flipkart-helpers";
import { prisma } from "./prisma";

export const LISTING_INCLUDE = {
  sellerAccount: { select: { id: true, accountName: true, sellerId: true } },
  template: { select: { id: true, templateCode: true, name: true } },
} satisfies Prisma.ListingInclude;

/**
 * Finds local rows for these SKUs. Rows logged without an account are included so the
 * first sync can claim them; a row that already belongs to the account wins.
 */
export async function findLocalListings(userId: string, accountId: string, skus: string[]) {
  const rows = await prisma.listing.findMany({
    where: {
      userId,
      sku: { in: skus },
      OR: [{ sellerAccountId: accountId }, { sellerAccountId: null }],
    },
    orderBy: { createdAt: "asc" },
  });
  const bySku = new Map<string, Listing>();
  for (const row of rows) {
    const current = bySku.get(row.sku);
    if (!current || (!current.sellerAccountId && row.sellerAccountId)) bySku.set(row.sku, row);
  }
  return bySku;
}

/** Writes Flipkart's details to the local row, leaving out anything Flipkart did not send. */
export function saveFlipkartListing(params: {
  userId: string;
  accountId: string;
  sku: string;
  details: FlipkartListingDetails;
  existing?: Listing;
  extra?: {
    productTitle?: string;
    category?: string;
    templateId?: string;
    templateCode?: string;
  };
}) {
  const { userId, accountId, sku, details, existing, extra = {} } = params;
  const mapped = mapDetailsToListing(details, existing?.locationId);
  const pkg = details.packages?.[0];
  const data = {
    ...extra,
    ...mapped,
    ...(pkg ? { packageDetails: pkg as Prisma.InputJsonObject } : {}),
    sellerAccountId: accountId,
    apiRaw: details as Prisma.InputJsonObject,
    syncedFromApi: true,
  };
  if (existing) {
    return prisma.listing.update({
      where: { id: existing.id },
      data,
      include: LISTING_INCLUDE,
    });
  }
  return prisma.listing.create({
    data: { ...data, userId, sku, productTitle: data.productTitle || sku },
    include: LISTING_INCLUDE,
  });
}
