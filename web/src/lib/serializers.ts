import type {
  Listing as PrismaListing,
  ListingTemplate as PrismaTemplate,
  SellerAccount as PrismaAccount,
} from "@prisma/client";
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
  return {
    id: row.id,
    user_id: row.userId,
    account_name: row.accountName,
    seller_id: row.sellerId,
    store_email: row.storeEmail,
    marketplace: row.marketplace,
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
    sku: row.sku,
    product_title: row.productTitle,
    category: row.category,
    mrp: row.mrp !== null ? Number(row.mrp) : null,
    selling_price: row.sellingPrice !== null ? Number(row.sellingPrice) : null,
    stock_qty: row.stockQty,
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
