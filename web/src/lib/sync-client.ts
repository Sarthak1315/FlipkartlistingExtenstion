import type { ListingEdits } from "./flipkart-helpers";
import type { ListingRecord, SellerAccount } from "./types";

const SKUS_PER_REQUEST = 50;

interface SyncResult {
  listings: ListingRecord[];
  notFound: string[];
  account: SellerAccount | null;
}

async function postSync(body: Record<string, unknown>) {
  const res = await fetch("/api/flipkart/listings/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Sync failed (HTTP ${res.status}).`);
  return json;
}

/**
 * Runs a full sync from the browser in small requests: list every SKU first, then load
 * details in groups. Pass `skus` to refresh only those. Finished groups are already saved,
 * so running it again after an error is safe.
 */
export async function syncFlipkartAccount(
  accountId: string,
  options: {
    skus?: string[];
    onProgress?: (message: string) => void;
    onBatch?: (listings: ListingRecord[]) => void;
  } = {}
): Promise<SyncResult> {
  const { onProgress, onBatch } = options;
  let skus = options.skus ?? [];

  if (!skus.length) {
    const found = new Set<string>();
    const seenPages = new Set<string>();
    let pageId: string | null = null;
    do {
      onProgress?.(`Finding listings... ${found.size} so far`);
      const page = await postSync({ seller_account_id: accountId, phase: "search", page_id: pageId });
      for (const sku of page.skus as string[]) found.add(sku);
      pageId = page.next_page_id;
      if (pageId && seenPages.has(pageId)) break; // never loop on a repeated page
      if (pageId) seenPages.add(pageId);
    } while (pageId);
    skus = [...found];
  }

  const result: SyncResult = { listings: [], notFound: [], account: null };
  for (let i = 0; i < skus.length; i += SKUS_PER_REQUEST) {
    onProgress?.(`Loading details... ${i} of ${skus.length}`);
    const batch = await postSync({
      seller_account_id: accountId,
      phase: "details",
      skus: skus.slice(i, i + SKUS_PER_REQUEST),
    });
    result.listings.push(...batch.listings);
    result.notFound.push(...batch.unavailable, ...batch.invalid);
    result.account = batch.account;
    onBatch?.(batch.listings);
  }
  return result;
}

export class PublishError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly problems: string[]
  ) {
    super(message);
  }
}

/** Sends one change to Flipkart. Resolves only after Flipkart has accepted it. */
export async function sendToFlipkart(body: {
  seller_account_id: string;
  mode: "create" | "update" | "price" | "inventory" | "status";
  sku: string;
  edits: ListingEdits;
  template_id?: string | null;
  product_title?: string;
  category?: string;
}): Promise<{ listing: ListingRecord; warnings: string[] }> {
  const res = await fetch("/api/flipkart/listings/publish", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new PublishError(
      json.error || `Request failed (HTTP ${res.status}).`,
      json.code ?? "",
      json.problems ?? []
    );
  }
  return json;
}
