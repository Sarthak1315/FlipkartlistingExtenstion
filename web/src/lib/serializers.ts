import type {
  Listing as PrismaListing,
  ListingTemplate as PrismaTemplate,
  SellerAccount as PrismaAccount,
} from "@prisma/client";
import { decryptSecret, maskSecret } from "./crypto";
import { sanitizeListingDefaults } from "./flipkart-helpers";
import type {
  CapturedField,
  ListingRecord,
  ListingStatus,
  ListingTemplate,
  SellerAccount,
  SellerAccountStatus,
  TemplateSummary,
} from "./types";

export function serializeSellerAccount(row: PrismaAccount): SellerAccount {
  const plainSecret = decryptSecret(row.appSecretEnc || "");
  return {
    id: row.id,
    user_id: row.userId,
    account_name: row.accountName,
    seller_id: row.sellerId,
    store_email: row.storeEmail,
    marketplace: row.marketplace,
    auth_flow: row.authFlow === "authorization_code" ? "authorization_code" : "client_credentials",
    app_id: row.appId || "",
    has_app_secret: Boolean(plainSecret),
    app_secret_masked: plainSecret ? maskSecret(plainSecret) : "",
    app_secret_unreadable: Boolean(row.appSecretEnc) && !plainSecret,
    listing_defaults: sanitizeListingDefaults(row.listingDefaults),
    has_access_token: Boolean(row.accessTokenEnc),
    has_refresh_token: Boolean(row.refreshTokenEnc),
    token_expires_at: row.tokenExpiresAt ? row.tokenExpiresAt.toISOString() : null,
    refresh_expires_at: row.refreshExpiresAt
      ? row.refreshExpiresAt.toISOString()
      : null,
    token_scope: row.tokenScope || "",
    last_synced_at: row.lastSyncedAt ? row.lastSyncedAt.toISOString() : null,
    last_api_error: row.lastApiError || "",
    is_default: row.isDefault,
    status: (row.status === "paused" ? "paused" : "active") as SellerAccountStatus,
    notes: row.notes,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

export function serializeTemplate(
  row: PrismaTemplate & {
    sellerAccount?: Pick<PrismaAccount, "id" | "accountName" | "sellerId"> | null;
  }
): ListingTemplate {
  return {
    id: row.id,
    template_code: row.templateCode,
    user_id: row.userId,
    seller_account_id: row.sellerAccountId,
    name: row.name,
    category: row.category,
    brand: row.brand,
    source_url: row.sourceUrl,
    fields: Array.isArray(row.fields) ? (row.fields as unknown as CapturedField[]) : [],
    summary:
      row.summary && typeof row.summary === "object" && !Array.isArray(row.summary)
        ? (row.summary as unknown as TemplateSummary)
        : {},
    usage_count: row.usageCount,
    last_used_at: row.lastUsedAt ? row.lastUsedAt.toISOString() : null,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
    seller_accounts: row.sellerAccount
      ? {
          id: row.sellerAccount.id,
          account_name: row.sellerAccount.accountName,
          seller_id: row.sellerAccount.sellerId,
        }
      : null,
  };
}

export function serializeListing(
  row: PrismaListing & {
    sellerAccount?: Pick<PrismaAccount, "id" | "accountName" | "sellerId"> | null;
    template?: Pick<PrismaTemplate, "id" | "templateCode" | "name"> | null;
  }
): ListingRecord {
  return {
    id: row.id,
    user_id: row.userId,
    seller_account_id: row.sellerAccountId,
    template_id: row.templateId,
    template_code: row.templateCode,
    flipkart_listing_id: row.flipkartListingId,
    listing_id: row.listingId || "",
    sku: row.sku,
    product_title: row.productTitle,
    category: row.category,
    mrp: row.mrp !== null ? Number(row.mrp) : null,
    selling_price: row.sellingPrice !== null ? Number(row.sellingPrice) : null,
    stock_qty: row.stockQty,
    hsn: row.hsn || "",
    tax_code: row.taxCode || "",
    fulfillment_profile: row.fulfillmentProfile || "NON_FBF",
    dispatch_sla: row.dispatchSla,
    shipping_provider: row.shippingProvider || "FLIPKART",
    procurement_type: row.procurementType || "REGULAR",
    location_id: row.locationId || "",
    package_details:
      row.packageDetails &&
      typeof row.packageDetails === "object" &&
      !Array.isArray(row.packageDetails)
        ? (row.packageDetails as Record<string, unknown>)
        : {},
    api_raw:
      row.apiRaw && typeof row.apiRaw === "object" && !Array.isArray(row.apiRaw)
        ? (row.apiRaw as Record<string, unknown>)
        : {},
    synced_from_api: Boolean(row.syncedFromApi),
    status: row.status as ListingStatus,
    listing_url: row.listingUrl,
    applied_fields: Array.isArray(row.appliedFields)
      ? (row.appliedFields as unknown as CapturedField[])
      : [],
    notes: row.notes,
    listed_at: row.listedAt.toISOString(),
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
    seller_accounts: row.sellerAccount
      ? {
          id: row.sellerAccount.id,
          account_name: row.sellerAccount.accountName,
          seller_id: row.sellerAccount.sellerId,
        }
      : null,
    listing_templates: row.template
      ? {
          id: row.template.id,
          template_code: row.template.templateCode,
          name: row.template.name,
        }
      : null,
  };
}
