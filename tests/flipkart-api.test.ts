import test from "node:test";
import assert from "node:assert/strict";
import { decryptSecret, encryptSecret, maskSecret } from "../web/src/lib/crypto.ts";
import {
  applyListingEdits,
  buildAuthorizationUrl,
  buildBasicAuthHeader,
  buildInventoryPayload,
  buildListingPayload,
  buildPricePayload,
  collectFlipkartErrors,
  detailsToEdits,
  extractLocations,
  getFlipkartBaseUrl,
  mapDetailsToListing,
  readSkuResult,
  sanitizeListingDefaults,
  splitSkus,
  validateListing,
  type FlipkartListingDetails,
  type ListingEdits,
} from "../web/src/lib/flipkart-helpers.ts";

process.env.AUTH_SECRET = "test-secret";

const SKU = "INTHERA-CREAM-50ML";
const EDITS: ListingEdits = {
  product_id: "CRMHABCDEFGH1234",
  mrp: "499",
  selling_price: "349",
  inventory: "25",
  location_id: "LOC123",
  hsn: "33049910",
  tax_code: "GST_18",
  listing_status: "ACTIVE",
  fulfillment_profile: "NON_FBF",
  dispatch_sla: "2",
  shipping_provider: "FLIPKART",
  procurement_type: "REGULAR",
  length: "10",
  breadth: "8",
  height: "6",
  weight: "0.15",
  manufacturer: "Inthera Care, Surat",
  packer: "Inthera Care, Surat",
  country_of_origin: "in",
  mfg_date: "2026-12-15",
  shelf_life_months: "24",
};

/** Shape documented for POST /listings/v3/details. */
const LIVE: FlipkartListingDetails = {
  listing_id: "LSTCRMHABCDEFGH1234XYZ",
  product_id: "CRMHABCDEFGH1234",
  product_title: "Inthera Foot Cream",
  price: { mrp: 499, flipkart_selling_price: 349, currency: "INR" },
  tax: { hsn: "33049910", tax_code: "GST_18" },
  listing_status: "ACTIVE",
  fulfillment_profile: "NON_FBF",
  fulfillment: {
    dispatch_sla: 2,
    shipping_provider: "FLIPKART",
    procurement_type: "REGULAR",
    forbid_shipping: "NATIONAL",
  },
  packages: [
    { id: "PKG1", name: "box", dimensions: { length: 10, breadth: 8, height: 6 }, weight: 0.15 },
  ],
  locations: [
    { id: "LOC1", status: "ENABLED", inventory: 5 },
    { id: "LOC2", status: "ENABLED", inventory: 7 },
  ],
  address_label: {
    manufacturer_details: ["Inthera Care"],
    packer_details: ["Inthera Care"],
    countries_of_origin: ["IN"],
  },
  dating_label: { mfg_date: 1781481600, shelf_life: 62208000, expiry_date: 1 },
  archived_status: "NONE",
};

test("secrets round-trip, are masked, and fail closed", () => {
  const enc = encryptSecret("fk-app-secret-99887766");
  assert.notEqual(enc, "fk-app-secret-99887766");
  assert.equal(decryptSecret(enc), "fk-app-secret-99887766");
  assert.equal(maskSecret("fk-app-secret-99887766"), "••••••••7766");
  assert.equal(maskSecret("short"), "••••");
  assert.equal(decryptSecret("plain text is not trusted"), "");

  process.env.AUTH_SECRET = "rotated";
  assert.equal(decryptSecret(enc), "");
  delete process.env.AUTH_SECRET;
  assert.throws(() => encryptSecret("x"), /AUTH_SECRET/);
  process.env.AUTH_SECRET = "test-secret";
});

test("auth header, base URL and authorize URL", () => {
  assert.equal(
    buildBasicAuthHeader("my-appId-1", "my-app-secret-1"),
    "Basic " + Buffer.from("my-appId-1:my-app-secret-1").toString("base64")
  );
  assert.equal(getFlipkartBaseUrl(), "https://api.flipkart.net");
  const url = new URL(
    buildAuthorizationUrl({ appId: "app-1", redirectUri: "https://x.in/cb", state: "s" })
  );
  assert.equal(url.pathname, "/oauth-service/oauth/authorize");
  assert.equal(url.searchParams.get("redirect_uri"), "https://x.in/cb");
});

test("a complete form becomes a valid create payload with every mandatory field", () => {
  const { details, errors } = applyListingEdits({}, EDITS, SKU);
  assert.deepEqual(errors, []);
  assert.deepEqual(validateListing(details), []);
  const entry = buildListingPayload(SKU, details, "create")[SKU];
  assert.equal(entry.product_id, "CRMHABCDEFGH1234");
  assert.deepEqual(entry.price, { mrp: 499, selling_price: 349, currency: "INR" });
  assert.deepEqual(entry.locations, [{ id: "LOC123", status: "ENABLED", inventory: 25 }]);
  assert.deepEqual(entry.address_label, {
    manufacturer_details: ["Inthera Care, Surat"],
    packer_details: ["Inthera Care, Surat"],
    countries_of_origin: ["IN"],
  });
  assert.deepEqual(entry.dating_label, {
    mfg_date: Date.UTC(2026, 11, 15) / 1000,
    shelf_life: 62208000,
  });
});

test("missing or wrong values are reported, never sent as zero", () => {
  const { details, errors } = applyListingEdits({}, { ...EDITS, inventory: "", mrp: "" }, SKU);
  assert.deepEqual(errors, []);
  const problems = validateListing(details).join(" ");
  assert.match(problems, /MRP/);
  assert.match(problems, /Stock/);

  const check = (edits: ListingEdits) => {
    const r = applyListingEdits({}, { ...EDITS, ...edits }, SKU);
    return [...r.errors, ...validateListing(r.details)].join(" ");
  };
  assert.match(check({ product_id: "SHORT" }), /FSN/);
  assert.match(check({ selling_price: "500" }), /higher than MRP/);
  assert.match(check({ mrp: "12abc" }), /must be a number/);
  assert.match(check({ location_id: "" }), /Location/);
  assert.match(check({ weight: "" }), /weight/i);
  assert.match(check({ country_of_origin: "CN" }), /Importer/);
  assert.match(check({ manufacturer: "" }), /Manufacturer/);
});

test("editing a live listing keeps everything that was not changed", () => {
  const { details, errors } = applyListingEdits(LIVE, { listing_status: "INACTIVE", hsn: "" }, SKU);
  assert.deepEqual(errors, []);
  const entry = buildListingPayload(SKU, details, "update")[SKU];
  assert.equal(entry.listing_status, "INACTIVE");
  assert.deepEqual(entry.tax, LIVE.tax);
  assert.deepEqual(entry.price, { mrp: 499, selling_price: 349, currency: "INR" });
  assert.deepEqual(entry.locations, LIVE.locations);
  assert.equal((entry.packages as { id: string }[])[0].id, "PKG1");
  // Response-only keys must not be sent back.
  assert.ok(!("listing_id" in entry) && !("product_title" in entry));
  assert.ok(!("forbid_shipping" in (entry.fulfillment as object)));
  assert.ok(!("expiry_date" in (entry.dating_label as object)));
  assert.equal(LIVE.listing_status, "ACTIVE", "the input is not mutated");
});

test("price and stock payloads carry product_id and only the chosen location", () => {
  const price = applyListingEdits(LIVE, { selling_price: 299 }, SKU).details;
  assert.deepEqual(buildPricePayload(SKU, price)[SKU], {
    product_id: "CRMHABCDEFGH1234",
    price: { mrp: 499, selling_price: 299, currency: "INR" },
  });
  const stock = applyListingEdits(LIVE, { inventory: "0", location_id: "LOC2" }, SKU).details;
  assert.deepEqual(buildInventoryPayload(SKU, stock, "LOC2")[SKU], {
    product_id: "CRMHABCDEFGH1234",
    locations: [{ id: "LOC2", inventory: 0 }],
  });
  assert.match(applyListingEdits(LIVE, { inventory: 3 }, SKU).errors.join(), /more than one/);
});

test("mapping keeps real values, sums stock, and leaves out blanks", () => {
  const mapped = mapDetailsToListing(LIVE, "LOC2");
  assert.equal(mapped.sellingPrice, 349);
  assert.equal(mapped.stockQty, 12);
  assert.equal(mapped.locationId, "LOC2");
  assert.equal(mapped.status, "active");
  assert.equal(mapDetailsToListing({ ...LIVE, archived_status: "ARCHIVED" }).status, "archived");
  // Nothing but the FSN came back: no price, title or stock keys to overwrite stored data.
  assert.deepEqual(mapDetailsToListing({ product_id: "CRMHABCDEFGH1234", product_title: "" }), {
    flipkartListingId: "CRMHABCDEFGH1234",
  });
  assert.equal(
    mapDetailsToListing({ locations: [{ id: "LOC1", inventory: 0 }] }).stockQty,
    0,
    "real zero stock is kept"
  );
});

test("details convert back to form values", () => {
  const edits = detailsToEdits(LIVE);
  assert.equal(edits.selling_price, 349);
  assert.equal(edits.shelf_life_months, 24);
  assert.equal(edits.mfg_date, "2026-06-15");
  assert.ok(!("shipping_local" in edits));
});

test("per-SKU results decide success, not the HTTP status", () => {
  assert.equal(readSkuResult({ [SKU]: { status: "success" } }, SKU).ok, true);
  assert.equal(readSkuResult({ [SKU]: { status: "warning" } }, SKU).ok, true);
  const failed = readSkuResult(
    {
      [SKU]: {
        status: "failure",
        errors: [{ severity: "ERROR", code: 1, description: "Bad listing" }],
        attribute_errors: [{ description: "is invalid", attribute: "hsn" }],
      },
    },
    SKU
  );
  assert.deepEqual(failed, { ok: false, messages: ["Bad listing", "hsn: is invalid"] });
  assert.equal(readSkuResult({}, SKU).ok, false, "a missing result is not a success");
});

test("error bodies of every documented shape are readable", () => {
  assert.deepEqual(collectFlipkartErrors({ errors: [{ description: "No", path: "price" }] }), [
    "price: No",
  ]);
  assert.deepEqual(
    collectFlipkartErrors({ error: "unauthorized", error_description: "Token expired" }),
    ["Token expired"]
  );
  assert.deepEqual(collectFlipkartErrors({}), []);
});

test("locations are found whatever the wrapper looks like", () => {
  const expected = [{ id: "LOC1", name: "Surat", status: "ENABLED" }];
  const row = { locationId: "LOC1", locationName: "Surat", status: "ENABLED" };
  assert.deepEqual(extractLocations({ locations: [row] }), expected);
  assert.deepEqual(extractLocations({ data: { result: [row] } }), expected);
  assert.deepEqual(extractLocations({ items: [{ id: "LOC1", name: "Surat", status: "ENABLED" }] }), expected);
  assert.deepEqual(extractLocations({ message: "none" }), []);
});

test("listing defaults accept only known keys", () => {
  assert.deepEqual(
    sanitizeListingDefaults({ location_id: " LOC1 ", packer: "", app_secret: "x", dispatch_sla: 2 }),
    { location_id: "LOC1", dispatch_sla: "2" }
  );
  assert.deepEqual(sanitizeListingDefaults(null), {});
});

test("SKUs split on commas and new lines but keep inner spaces", () => {
  assert.deepEqual(splitSkus("FOOT CREAM 1, B-2\nB-2,, C"), ["FOOT CREAM 1", "B-2", "C"]);
});
