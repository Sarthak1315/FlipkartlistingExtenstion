/**
 * Pure helpers for the Flipkart Marketplace Seller API (Listings v3).
 * No database or Next.js imports, so `node --test` can load this file directly.
 * Reference: https://seller.flipkart.com/api-docs/listing-api-docs/LMAPIRef.html
 */

export type FlipkartAuthFlow = "client_credentials" | "authorization_code";

export const MAX_SKUS_PER_CALL = 10;
const SECONDS_PER_MONTH = 30 * 24 * 60 * 60; // Flipkart documents 60 months as 155520000 s

export const TAX_CODES = [
  "GST_0",
  "GST_3",
  "GST_5",
  "GST_12",
  "GST_18",
  "GST_28",
  "GST_40",
  "GST_APPAREL",
  "GST_Footwear",
];
export const SHIPPING_PROVIDERS = ["FLIPKART", "SELLER", "FLIPKART_SELLER"];
export const PROCUREMENT_TYPES = [
  "REGULAR",
  "EXPRESS",
  "INTERNATIONAL",
  "MADE_TO_ORDER",
  "DOMESTIC",
];
export const FULFILLMENT_PROFILES = [
  "NON_FBF",
  "FBF_LITE",
  "FBF",
  "FBF_AND_FBF_LITE",
  "FBF_AND_NON_FBF",
];

// ============================================================
// Auth helpers
// ============================================================

/** Partner (authorization code) apps are only for managing other sellers' accounts. */
export function isPartnerOAuthEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_PARTNER_OAUTH === "true";
}

export function getFlipkartBaseUrl(): string {
  return (process.env.FLIPKART_API_BASE_URL || "https://api.flipkart.net").replace(/\/+$/, "");
}

export function buildBasicAuthHeader(appId: string, appSecret: string): string {
  const encoded = Buffer.from(`${appId}:${appSecret}`, "utf8").toString("base64");
  return `Basic ${encoded}`;
}

export function buildAuthorizationUrl(params: {
  appId: string;
  redirectUri: string;
  state: string;
}): string {
  const qs = new URLSearchParams({
    client_id: params.appId,
    redirect_uri: params.redirectUri,
    response_type: "code",
    scope: "Seller_Api",
    state: params.state,
  });
  return `${getFlipkartBaseUrl()}/oauth-service/oauth/authorize?${qs.toString()}`;
}

// ============================================================
// Types
// ============================================================

export interface FlipkartLocation {
  id: string;
  status?: string;
  inventory?: number;
}

export interface FlipkartPackage {
  id?: string;
  name?: string;
  dimensions?: { length?: number; breadth?: number; height?: number };
  weight?: number;
  [key: string]: unknown;
}

/** One SKU as returned by POST /listings/v3/details (and, minus a few keys, as sent to create/update). */
export interface FlipkartListingDetails {
  listing_id?: string;
  product_id?: string;
  product_title?: string;
  product_url?: string;
  price?: {
    mrp?: number;
    selling_price?: number;
    flipkart_selling_price?: number;
    currency?: string;
  };
  tax?: { hsn?: string; tax_code?: string };
  listing_status?: string;
  shipping_fees?: { local?: number; zonal?: number; national?: number; currency?: string };
  fulfillment_profile?: string;
  fulfillment?: {
    dispatch_sla?: number;
    shipping_provider?: string;
    procurement_type?: string;
    [key: string]: unknown;
  };
  packages?: FlipkartPackage[];
  locations?: FlipkartLocation[];
  address_label?: {
    manufacturer_details?: string[];
    importer_details?: string[];
    packer_details?: string[];
    countries_of_origin?: string[];
  };
  dating_label?: { mfg_date?: number; shelf_life?: number; [key: string]: unknown };
  archived_status?: string;
  [key: string]: unknown;
}

/** Flat form values. Blank means "not provided", never zero. */
export type ListingEdits = Partial<
  Record<
    | "product_id"
    | "mrp"
    | "selling_price"
    | "inventory"
    | "location_id"
    | "hsn"
    | "tax_code"
    | "listing_status"
    | "fulfillment_profile"
    | "dispatch_sla"
    | "shipping_provider"
    | "procurement_type"
    | "length"
    | "breadth"
    | "height"
    | "weight"
    | "shipping_local"
    | "shipping_zonal"
    | "shipping_national"
    | "manufacturer"
    | "packer"
    | "importer"
    | "country_of_origin"
    | "mfg_date"
    | "shelf_life_months",
    string | number | null
  >
>;

/** Per-account values reused on every publish (stored in seller_accounts.listing_defaults). */
export const LISTING_DEFAULT_KEYS = [
  "location_id",
  "manufacturer",
  "packer",
  "importer",
  "country_of_origin",
  "dispatch_sla",
  "shipping_provider",
  "procurement_type",
  "shipping_local",
  "shipping_zonal",
  "shipping_national",
] as const;
export type ListingDefaults = Partial<Record<(typeof LISTING_DEFAULT_KEYS)[number], string>>;

export function sanitizeListingDefaults(raw: unknown): ListingDefaults {
  const out: ListingDefaults = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const key of LISTING_DEFAULT_KEYS) {
    const value = (raw as Record<string, unknown>)[key];
    if (typeof value !== "string" && typeof value !== "number") continue;
    const text = String(value).trim().slice(0, 1000);
    if (text) out[key] = text;
  }
  return out;
}

// ============================================================
// Applying form values onto a listing
// ============================================================

function text(value: unknown): string {
  return value === null || value === undefined ? "" : String(value).trim();
}

/**
 * Returns a copy of `base` with every non-blank edit applied. Blank edits leave the
 * base value alone, so updating a live listing never wipes a field nobody touched.
 */
export function applyListingEdits(
  base: FlipkartListingDetails,
  edits: ListingEdits,
  sku: string
): { details: FlipkartListingDetails; errors: string[] } {
  const errors: string[] = [];
  const details: FlipkartListingDetails = structuredClone(base);

  const num = (key: keyof ListingEdits, label: string): number | undefined => {
    const raw = text(edits[key]);
    if (!raw) return undefined;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      errors.push(`${label} must be a number.`);
      return undefined;
    }
    return parsed;
  };
  const str = (key: keyof ListingEdits): string | undefined => text(edits[key]) || undefined;

  if (!details.product_id) details.product_id = str("product_id");

  const mrp = num("mrp", "MRP");
  const sellingPrice = num("selling_price", "Selling price");
  const currentSelling = details.price?.selling_price ?? details.price?.flipkart_selling_price;
  details.price = {
    ...(details.price?.mrp !== undefined ? { mrp: details.price.mrp } : {}),
    ...(currentSelling !== undefined ? { selling_price: currentSelling } : {}),
    ...(mrp !== undefined ? { mrp } : {}),
    ...(sellingPrice !== undefined ? { selling_price: sellingPrice } : {}),
    currency: details.price?.currency || "INR",
  };

  const hsn = str("hsn");
  const taxCode = str("tax_code");
  details.tax = {
    ...details.tax,
    ...(hsn ? { hsn } : {}),
    ...(taxCode ? { tax_code: taxCode } : {}),
  };

  if (str("listing_status")) details.listing_status = str("listing_status");
  if (str("fulfillment_profile")) details.fulfillment_profile = str("fulfillment_profile");

  const sla = num("dispatch_sla", "Dispatch SLA");
  const provider = str("shipping_provider");
  const procurement = str("procurement_type");
  details.fulfillment = {
    ...details.fulfillment,
    ...(sla !== undefined ? { dispatch_sla: sla } : {}),
    ...(provider ? { shipping_provider: provider } : {}),
    ...(procurement ? { procurement_type: procurement } : {}),
  };

  const local = num("shipping_local", "Local shipping fee");
  const zonal = num("shipping_zonal", "Zonal shipping fee");
  const national = num("shipping_national", "National shipping fee");
  if (local !== undefined || zonal !== undefined || national !== undefined) {
    details.shipping_fees = {
      ...details.shipping_fees,
      ...(local !== undefined ? { local } : {}),
      ...(zonal !== undefined ? { zonal } : {}),
      ...(national !== undefined ? { national } : {}),
      currency: details.shipping_fees?.currency || "INR",
    };
  }

  const inventory = num("inventory", "Stock");
  let locationId = str("location_id");
  const locations = [...(details.locations ?? [])];
  if (inventory !== undefined) {
    if (!locationId && locations.length === 1) locationId = locations[0].id;
    if (!locationId) {
      errors.push(
        locations.length > 1
          ? "This listing has stock in more than one location. Choose which one to change."
          : "Location ID is required. Use Load locations in Accounts & API Settings."
      );
    } else {
      const index = locations.findIndex((loc) => loc.id === locationId);
      if (index >= 0) locations[index] = { ...locations[index], inventory };
      else locations.push({ id: locationId, status: "ENABLED", inventory });
    }
  }
  details.locations = locations;

  const size = {
    length: num("length", "Length"),
    breadth: num("breadth", "Breadth"),
    height: num("height", "Height"),
  };
  const weight = num("weight", "Weight");
  const given = [size.length, size.breadth, size.height, weight];
  if (given.some((v) => v !== undefined)) {
    const first = details.packages?.[0] ?? {};
    const dimensions = {
      length: size.length ?? first.dimensions?.length,
      breadth: size.breadth ?? first.dimensions?.breadth,
      height: size.height ?? first.dimensions?.height,
    };
    const finalWeight = weight ?? first.weight;
    if ([...Object.values(dimensions), finalWeight].some((v) => v === undefined || v <= 0)) {
      errors.push("Package length, breadth, height and weight must all be filled in and above 0.");
    } else {
      details.packages = [
        { ...first, name: first.name || sku.slice(0, 64), dimensions, weight: finalWeight },
        ...(details.packages ?? []).slice(1),
      ];
    }
  }

  const manufacturer = str("manufacturer");
  const packer = str("packer");
  const importer = str("importer");
  const country = str("country_of_origin")?.toUpperCase();
  details.address_label = {
    ...details.address_label,
    ...(manufacturer ? { manufacturer_details: [manufacturer] } : {}),
    ...(packer ? { packer_details: [packer] } : {}),
    ...(importer ? { importer_details: [importer] } : {}),
    ...(country ? { countries_of_origin: country.split(/[\s,]+/).filter(Boolean) } : {}),
  };

  const mfgDate = str("mfg_date");
  const shelfLife = num("shelf_life_months", "Shelf life");
  if (mfgDate || shelfLife !== undefined) {
    details.dating_label = { ...details.dating_label };
    if (mfgDate) {
      const ms = /^\d{4}-\d{2}-\d{2}$/.test(mfgDate) ? Date.parse(`${mfgDate}T00:00:00Z`) : NaN;
      if (Number.isNaN(ms)) errors.push("Manufacturing date must be a valid date.");
      else details.dating_label.mfg_date = Math.floor(ms / 1000);
    }
    if (shelfLife !== undefined) {
      if (!Number.isInteger(shelfLife) || shelfLife < 1 || shelfLife > 60) {
        errors.push("Shelf life must be 1 to 60 whole months.");
      } else details.dating_label.shelf_life = shelfLife * SECONDS_PER_MONTH;
    }
  }

  return { details, errors };
}

// ============================================================
// Validation
// ============================================================

export function validateProductId(details: FlipkartListingDetails): string[] {
  return /^[A-Za-z0-9]{13,16}$/.test(details.product_id ?? "")
    ? []
    : ["Flipkart Product ID (FSN) must be 13 to 16 letters and numbers."];
}

export function validatePrice(details: FlipkartListingDetails): string[] {
  const errors: string[] = [];
  const mrp = details.price?.mrp;
  const selling = details.price?.selling_price;
  if (!Number.isInteger(mrp) || mrp! <= 0) errors.push("MRP must be a whole number above 0.");
  if (!Number.isInteger(selling) || selling! <= 0) {
    errors.push("Selling price must be a whole number above 0.");
  }
  if (!errors.length && selling! > mrp!) errors.push("Selling price cannot be higher than MRP.");
  return errors;
}

export function validateInventory(details: FlipkartListingDetails): string[] {
  const locations = details.locations ?? [];
  if (!locations.length) return ["Stock and a location are required."];
  return locations.every((l) => l.id && Number.isInteger(l.inventory) && l.inventory! >= 0)
    ? []
    : ["Stock must be a whole number, 0 or more, for every location."];
}

/** Checks everything Flipkart documents as mandatory for a full create/update call. */
export function validateListing(details: FlipkartListingDetails): string[] {
  const errors = [
    ...validateProductId(details),
    ...validatePrice(details),
    ...validateInventory(details),
  ];
  if (!/^\d{4,8}$/.test(details.tax?.hsn ?? "")) errors.push("HSN must be 4 to 8 digits.");
  if (!details.tax?.tax_code) errors.push("Tax code is required.");
  if (!["ACTIVE", "INACTIVE"].includes(details.listing_status ?? "")) {
    errors.push("Listing status must be ACTIVE or INACTIVE.");
  }
  if (!FULFILLMENT_PROFILES.includes(details.fulfillment_profile ?? "")) {
    errors.push("Fulfillment profile is required.");
  }
  if (!SHIPPING_PROVIDERS.includes(details.fulfillment?.shipping_provider ?? "")) {
    errors.push("Shipping provider is required.");
  }
  if (!PROCUREMENT_TYPES.includes(details.fulfillment?.procurement_type ?? "")) {
    errors.push("Procurement type is required.");
  }
  const sla = details.fulfillment?.dispatch_sla;
  if (sla !== undefined && (!Number.isInteger(sla) || sla < 0)) {
    errors.push("Dispatch SLA must be a whole number of days.");
  }
  const fees = details.shipping_fees;
  if (
    fees &&
    [fees.local, fees.zonal, fees.national].some(
      (v) => v !== undefined && (!Number.isInteger(v) || v < 0)
    )
  ) {
    errors.push("Shipping fees must be whole numbers, 0 or more.");
  }
  const label = details.address_label ?? {};
  if (!label.manufacturer_details?.length) errors.push("Manufacturer details are required.");
  if (!label.packer_details?.length) errors.push("Packer details are required.");
  const countries = label.countries_of_origin ?? [];
  if (!countries.length || !countries.every((c) => /^[A-Z]{2}$/.test(c))) {
    errors.push("Country of origin must be a 2-letter code, for example IN.");
  } else if (countries.some((c) => c !== "IN") && !label.importer_details?.length) {
    errors.push("Importer details are required when the country of origin is not India.");
  }
  return errors;
}

// ============================================================
// Request payloads
// ============================================================

/** Drops response-only keys (listing_id, product_title, expiry_date, ...) before sending. */
export function buildListingPayload(
  sku: string,
  details: FlipkartListingDetails,
  mode: "create" | "update"
): Record<string, Record<string, unknown>> {
  const fulfillment = details.fulfillment ?? {};
  const dating = details.dating_label ?? {};
  const payload: Record<string, unknown> = {
    product_id: details.product_id,
    price: {
      mrp: details.price?.mrp,
      selling_price: details.price?.selling_price,
      currency: details.price?.currency || "INR",
    },
    tax: { hsn: details.tax?.hsn, tax_code: details.tax?.tax_code },
    listing_status: details.listing_status,
    fulfillment_profile: details.fulfillment_profile,
    fulfillment: {
      dispatch_sla: fulfillment.dispatch_sla,
      shipping_provider: fulfillment.shipping_provider,
      procurement_type: fulfillment.procurement_type,
    },
    locations: (details.locations ?? []).map((loc) => ({
      id: loc.id,
      status: loc.status || "ENABLED",
      inventory: loc.inventory,
    })),
    address_label: details.address_label,
  };
  if (details.shipping_fees) payload.shipping_fees = details.shipping_fees;
  if (details.packages?.length) {
    payload.packages = details.packages.map((pkg) => {
      const { id, ...rest } = pkg;
      return mode === "update" && id ? { id, ...rest } : rest;
    });
  }
  if (dating.mfg_date !== undefined || dating.shelf_life !== undefined) {
    payload.dating_label = { mfg_date: dating.mfg_date, shelf_life: dating.shelf_life };
  }
  if (mode === "update" && details.archived_status) {
    payload.archived_status = details.archived_status;
  }
  return { [sku]: payload };
}

export function buildPricePayload(sku: string, details: FlipkartListingDetails) {
  return {
    [sku]: {
      product_id: details.product_id,
      price: {
        mrp: details.price?.mrp,
        selling_price: details.price?.selling_price,
        currency: details.price?.currency || "INR",
      },
    },
  };
}

/** Sends only the location being changed, so stock elsewhere is left alone. */
export function buildInventoryPayload(
  sku: string,
  details: FlipkartListingDetails,
  locationId?: string
) {
  const locations = (details.locations ?? []).filter((l) => !locationId || l.id === locationId);
  return {
    [sku]: {
      product_id: details.product_id,
      locations: locations.map((l) => ({ id: l.id, inventory: l.inventory })),
    },
  };
}

// ============================================================
// Responses
// ============================================================

function describeError(raw: unknown): string {
  if (typeof raw === "string") return raw;
  if (!raw || typeof raw !== "object") return "";
  const e = raw as Record<string, unknown>;
  const message = text(e.description) || text(e.message) || (text(e.code) && `Error ${text(e.code)}`);
  const where = text(e.attribute) || text(e.path);
  return where && message ? `${where}: ${message}` : message || where;
}

/** Collects every readable message from a Flipkart error body or per-SKU result. */
export function collectFlipkartErrors(body: unknown): string[] {
  if (!body || typeof body !== "object") return [];
  const obj = body as Record<string, unknown>;
  const found = [
    ...(Array.isArray(obj.errors) ? obj.errors : []),
    ...(Array.isArray(obj.attribute_errors) ? obj.attribute_errors : []),
  ]
    .map(describeError)
    .filter(Boolean);
  if (!found.length) {
    const single = text(obj.error_description) || text(obj.message) || describeError(obj.error);
    if (single) found.push(single);
  }
  return [...new Set(found)];
}

/** HTTP 200 does not mean success: each SKU carries its own status. */
export function readSkuResult(
  data: Record<string, unknown>,
  sku: string
): { ok: boolean; messages: string[] } {
  const result = data?.[sku];
  if (!result || typeof result !== "object") {
    return {
      ok: false,
      messages: [
        ...collectFlipkartErrors(data),
        "Flipkart did not confirm this SKU. Sync it to see its current state before trying again.",
      ],
    };
  }
  const status = text((result as Record<string, unknown>).status).toLowerCase();
  const messages = collectFlipkartErrors(result);
  if (status === "success" || status === "warning") return { ok: true, messages };
  return {
    ok: false,
    messages: messages.length ? messages : [`Flipkart returned status "${status || "unknown"}".`],
  };
}

export interface MappedListing {
  flipkartListingId?: string;
  listingId?: string;
  productTitle?: string;
  listingUrl?: string;
  mrp?: number;
  sellingPrice?: number;
  stockQty?: number;
  hsn?: string;
  taxCode?: string;
  fulfillmentProfile?: string;
  dispatchSla?: number;
  shippingProvider?: string;
  procurementType?: string;
  locationId?: string;
  status?: "active" | "inactive" | "archived";
}

/**
 * Maps API details to our columns. Anything Flipkart did not send is left out of the
 * result entirely, so saving it can never overwrite a stored value with a blank.
 */
export function mapDetailsToListing(
  details: FlipkartListingDetails,
  currentLocationId = ""
): MappedListing {
  const locations = details.locations ?? [];
  const location = locations.find((l) => l.id === currentLocationId) ?? locations[0];
  const archived = text(details.archived_status).toUpperCase() === "ARCHIVED";
  const status = text(details.listing_status).toUpperCase();

  const mapped: Record<string, unknown> = {
    flipkartListingId: text(details.product_id),
    listingId: text(details.listing_id),
    productTitle: text(details.product_title),
    listingUrl: text(details.product_url),
    mrp: details.price?.mrp,
    sellingPrice: details.price?.selling_price ?? details.price?.flipkart_selling_price,
    stockQty: locations.length
      ? locations.reduce((sum, l) => sum + Number(l.inventory ?? 0), 0)
      : undefined,
    hsn: text(details.tax?.hsn),
    taxCode: text(details.tax?.tax_code),
    fulfillmentProfile: text(details.fulfillment_profile),
    dispatchSla: details.fulfillment?.dispatch_sla,
    shippingProvider: text(details.fulfillment?.shipping_provider),
    procurementType: text(details.fulfillment?.procurement_type),
    locationId: text(location?.id),
    status: archived
      ? "archived"
      : status === "ACTIVE"
        ? "active"
        : status === "INACTIVE"
          ? "inactive"
          : undefined,
  };
  return Object.fromEntries(
    Object.entries(mapped).filter(([, v]) => v !== undefined && v !== null && v !== "")
  ) as MappedListing;
}

/** Turns stored API details back into flat form values (used to prefill the publish form). */
export function detailsToEdits(details: FlipkartListingDetails): ListingEdits {
  const pkg = details.packages?.[0];
  const label = details.address_label ?? {};
  const dating = details.dating_label ?? {};
  const raw: ListingEdits = {
    product_id: details.product_id,
    mrp: details.price?.mrp,
    selling_price: details.price?.selling_price ?? details.price?.flipkart_selling_price,
    hsn: details.tax?.hsn,
    tax_code: details.tax?.tax_code,
    listing_status: details.listing_status,
    fulfillment_profile: details.fulfillment_profile,
    dispatch_sla: details.fulfillment?.dispatch_sla,
    shipping_provider: details.fulfillment?.shipping_provider,
    procurement_type: details.fulfillment?.procurement_type,
    length: pkg?.dimensions?.length,
    breadth: pkg?.dimensions?.breadth,
    height: pkg?.dimensions?.height,
    weight: pkg?.weight,
    shipping_local: details.shipping_fees?.local,
    shipping_zonal: details.shipping_fees?.zonal,
    shipping_national: details.shipping_fees?.national,
    manufacturer: label.manufacturer_details?.join("; "),
    packer: label.packer_details?.join("; "),
    importer: label.importer_details?.join("; "),
    country_of_origin: label.countries_of_origin?.join(", "),
    mfg_date: dating.mfg_date
      ? new Date(dating.mfg_date * 1000).toISOString().slice(0, 10)
      : undefined,
    shelf_life_months: dating.shelf_life
      ? Math.round(dating.shelf_life / SECONDS_PER_MONTH)
      : undefined,
  };
  return Object.fromEntries(
    Object.entries(raw).filter(([, v]) => v !== undefined && v !== null && v !== "")
  ) as ListingEdits;
}

export interface SellerLocation {
  id: string;
  name: string;
  status: string;
}

/**
 * Flipkart's public docs do not show the allLocations response, so this accepts the
 * likely key spellings and looks for the first array of objects that carry an ID.
 */
export function extractLocations(body: unknown, depth = 0): SellerLocation[] {
  if (depth > 4 || !body || typeof body !== "object") return [];
  if (Array.isArray(body)) {
    const rows = body
      .map((raw) => {
        const row = (raw ?? {}) as Record<string, unknown>;
        return {
          id: text(row.locationId ?? row.location_id ?? row.id),
          name: text(row.locationName ?? row.location_name ?? row.name),
          status: text(row.status ?? row.locationStatus ?? row.location_status),
        };
      })
      .filter((row) => row.id);
    if (rows.length) return rows;
  }
  for (const value of Object.values(body)) {
    const nested = extractLocations(value, depth + 1);
    if (nested.length) return nested;
  }
  return [];
}

/** SKUs may contain spaces, so only commas and line breaks separate them. */
export function splitSkus(raw: string): string[] {
  return [...new Set(raw.split(/[,\r\n]+/).map((s) => s.trim()).filter(Boolean))];
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
