import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { getAuthenticatedContext } from "@/lib/auth-server";
import {
  ensureValidFlipkartToken,
  fetchListingDetails,
  sendListingChange,
} from "@/lib/flipkart-api";
import {
  applyListingEdits,
  buildInventoryPayload,
  buildListingPayload,
  buildPricePayload,
  readSkuResult,
  validateInventory,
  validateListing,
  validatePrice,
  validateProductId,
  type FlipkartListingDetails,
  type ListingEdits,
} from "@/lib/flipkart-helpers";
import { findLocalListings, saveFlipkartListing } from "@/lib/listing-store";
import { prisma } from "@/lib/prisma";
import { serializeListing } from "@/lib/serializers";
import { isUuid } from "@/lib/template-helpers";

export const maxDuration = 60;

const MODES = ["create", "update", "price", "inventory", "status"] as const;
type Mode = (typeof MODES)[number];

/** Quick edits may only touch their own fields, whatever else the request contains. */
const QUICK_FIELDS: Partial<Record<Mode, (keyof ListingEdits)[]>> = {
  price: ["mrp", "selling_price"],
  inventory: ["inventory", "location_id"],
  status: ["listing_status"],
};

export async function OPTIONS() {
  return handleOptions();
}

export async function POST(request: NextRequest) {
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) return jsonError(error || "Unauthorized", status);

  let body: {
    seller_account_id?: string;
    mode?: string;
    sku?: string;
    edits?: ListingEdits;
    template_id?: string | null;
    product_title?: string;
    category?: string;
  };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  const mode = body.mode as Mode;
  const accountId = String(body.seller_account_id ?? "").trim();
  const sku = String(body.sku ?? "").trim();
  if (!MODES.includes(mode)) return jsonError("Unknown publish mode.", 400);
  if (!isUuid(accountId)) return jsonError("Select a Flipkart account first.", 400);
  if (!sku) return jsonError("Seller SKU is required.", 400);

  const quickFields = QUICK_FIELDS[mode];
  const rawEdits = body.edits && typeof body.edits === "object" ? body.edits : {};
  const edits: ListingEdits = quickFields
    ? Object.fromEntries(quickFields.map((key) => [key, rawEdits[key]]))
    : rawEdits;

  try {
    const found = await prisma.sellerAccount.findFirst({
      where: { id: accountId, userId: ctx.user.id },
    });
    if (!found) return jsonError("Seller account not found.", 404);
    if (found.status === "paused") {
      return jsonError(`"${found.accountName}" is paused. Activate it before publishing.`, 400);
    }
    const account = await ensureValidFlipkartToken(found);

    // Always start from what is live now. For a create this also stops us overwriting:
    // Flipkart's create call silently replaces a listing whose SKU already exists.
    const live = (await fetchListingDetails(account, [sku])).available[sku] as
      | FlipkartListingDetails
      | undefined;
    if (mode === "create" && live) {
      return jsonError(
        `SKU "${sku}" already exists in "${account.accountName}". Use Update to change it.`,
        409,
        { code: "SKU_EXISTS" }
      );
    }
    if (mode !== "create" && !live) {
      return jsonError(`SKU "${sku}" was not found in "${account.accountName}" on Flipkart.`, 404);
    }

    const { details, errors } = applyListingEdits(live ?? {}, edits, sku);
    const problems = [
      ...errors,
      ...(mode === "create" || mode === "update" ? validateListing(details) : []),
      ...(mode === "price" ? [...validateProductId(details), ...validatePrice(details)] : []),
      ...(mode === "inventory"
        ? [
            ...validateProductId(details),
            ...(String(edits.inventory ?? "").trim() ? [] : ["Enter the new stock."]),
            ...validateInventory(details),
          ]
        : []),
      ...(mode === "status" && !["ACTIVE", "INACTIVE"].includes(details.listing_status ?? "")
        ? ["Status must be ACTIVE or INACTIVE."]
        : []),
    ];
    if (problems.length) {
      return jsonError([...new Set(problems)].join(" "), 400, {
        problems: [...new Set(problems)],
      });
    }

    const locationId = String(edits.location_id ?? "").trim() || undefined;
    const response =
      mode === "price"
        ? await sendListingChange(account, "price", buildPricePayload(sku, details))
        : mode === "inventory"
          ? await sendListingChange(
              account,
              "inventory",
              buildInventoryPayload(sku, details, locationId)
            )
          : await sendListingChange(
              account,
              mode === "create" ? "create" : "update",
              buildListingPayload(sku, details, mode === "create" ? "create" : "update")
            );

    const result = readSkuResult(response, sku);
    if (!result.ok) {
      return jsonError(`Flipkart rejected "${sku}". ${result.messages.join(" ")}`, 422, {
        problems: result.messages,
      });
    }

    // From here the change is live, so a local failure must not look like a failed publish.
    try {
      const template =
        mode === "create" && isUuid(String(body.template_id ?? ""))
          ? await prisma.listingTemplate.findFirst({
              where: { id: String(body.template_id), userId: ctx.user.id },
            })
          : null;
      if (template) {
        await prisma.listingTemplate.update({
          where: { id: template.id },
          data: { usageCount: { increment: 1 }, lastUsedAt: new Date() },
        });
      }
      const existing = (await findLocalListings(ctx.user.id, account.id, [sku])).get(sku);
      const title = String(body.product_title ?? "").trim();
      const category = String(body.category ?? "").trim();
      const saved = await saveFlipkartListing({
        userId: ctx.user.id,
        accountId: account.id,
        sku,
        details,
        existing,
        extra: {
          ...(title ? { productTitle: title } : {}),
          ...(category ? { category } : {}),
          ...(template ? { templateId: template.id, templateCode: template.templateCode } : {}),
        },
      });
      return jsonOk({ listing: serializeListing(saved), warnings: result.messages });
    } catch {
      return jsonError(
        `Flipkart accepted the change to "${sku}", but it could not be saved here. Sync this SKU to bring it up to date.`,
        500
      );
    }
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Could not reach Flipkart.", 502);
  }
}
