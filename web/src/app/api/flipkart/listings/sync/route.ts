import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { getAuthenticatedContext } from "@/lib/auth-server";
import {
  ensureValidFlipkartToken,
  fetchListingDetails,
  searchListings,
} from "@/lib/flipkart-api";
import { chunk, MAX_SKUS_PER_CALL } from "@/lib/flipkart-helpers";
import { findLocalListings, saveFlipkartListing } from "@/lib/listing-store";
import { prisma } from "@/lib/prisma";
import { serializeListing, serializeSellerAccount } from "@/lib/serializers";
import { isUuid } from "@/lib/template-helpers";

export const maxDuration = 60;

const MAX_SKUS_PER_REQUEST = 50;

export async function OPTIONS() {
  return handleOptions();
}

/**
 * The browser drives a sync in small steps so a large catalogue never hits the host's
 * request time limit:
 *   { phase: "search", page_id }  -> one page of SKU IDs (nothing is saved)
 *   { phase: "details", skus }    -> fetch and save up to 50 SKUs
 */
export async function POST(request: NextRequest) {
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) return jsonError(error || "Unauthorized", status);

  let body: {
    seller_account_id?: string;
    phase?: string;
    page_id?: string | null;
    skus?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  const accountId = String(body.seller_account_id ?? "").trim();
  if (!isUuid(accountId)) return jsonError("Select a Flipkart account first.", 400);

  try {
    const found = await prisma.sellerAccount.findFirst({
      where: { id: accountId, userId: ctx.user.id },
    });
    if (!found) return jsonError("Seller account not found.", 404);

    if (body.phase === "search") {
      const page = await searchListings(found, body.page_id ? String(body.page_id) : null);
      return jsonOk({ skus: page.listings.map((l) => l.sku), next_page_id: page.nextPageId });
    }
    if (body.phase !== "details") return jsonError("Unknown sync phase.", 400);

    const skus = Array.isArray(body.skus)
      ? [...new Set(body.skus.map((s) => String(s).trim()).filter(Boolean))]
      : [];
    if (!skus.length) return jsonError("No SKUs to sync.", 400);
    if (skus.length > MAX_SKUS_PER_REQUEST) {
      return jsonError(`At most ${MAX_SKUS_PER_REQUEST} SKUs per request.`, 400);
    }

    // Renew the token once up front so the parallel calls below share it.
    const account = await ensureValidFlipkartToken(found);
    const [results, localRows] = await Promise.all([
      Promise.all(chunk(skus, MAX_SKUS_PER_CALL).map((c) => fetchListingDetails(account, c))),
      findLocalListings(ctx.user.id, account.id, skus),
    ]);

    const writes = results.flatMap((result) =>
      Object.entries(result.available).map(([sku, details]) =>
        saveFlipkartListing({
          userId: ctx.user.id,
          accountId: account.id,
          sku,
          details,
          existing: localRows.get(sku),
        })
      )
    );
    const saved = writes.length ? await prisma.$transaction(writes) : [];
    const updatedAccount = await prisma.sellerAccount.update({
      where: { id: account.id },
      data: { lastSyncedAt: new Date(), lastApiError: "" },
    });

    return jsonOk({
      listings: saved.map(serializeListing),
      unavailable: results.flatMap((r) => r.unavailable),
      invalid: results.flatMap((r) => r.invalid),
      account: serializeSellerAccount(updatedAccount),
    });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Sync failed.", 502);
  }
}
