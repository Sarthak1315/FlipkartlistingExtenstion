import test from "node:test";
import assert from "node:assert/strict";
import { decryptSecret, encryptSecret, maskSecret } from "../web/src/lib/crypto.ts";
import {
  buildAuthorizationUrl,
  buildBasicAuthHeader,
  buildFlipkartCreatePayload,
  getFlipkartBaseUrl,
} from "../web/src/lib/flipkart-helpers.ts";

test("encryptSecret and decryptSecret round-trip cleanly and maskSecret hides prefix", () => {
  const secret = "fk-app-secret-99887766";
  const enc = encryptSecret(secret);
  assert.ok(enc.startsWith("v1:"));
  assert.notEqual(enc, secret);
  assert.equal(decryptSecret(enc), secret);
  assert.equal(maskSecret(secret), "••••••••7766");
  assert.equal(encryptSecret(""), "");
});

test("buildBasicAuthHeader encodes appId:appSecret as base64", () => {
  const header = buildBasicAuthHeader("my-appId-1", "my-app-secret-1");
  const expected =
    "Basic " + Buffer.from("my-appId-1:my-app-secret-1", "utf8").toString("base64");
  assert.equal(header, expected);
});

test("getFlipkartBaseUrl and buildAuthorizationUrl generate valid production & sandbox URLs", () => {
  assert.equal(getFlipkartBaseUrl("production"), "https://api.flipkart.net");
  assert.equal(getFlipkartBaseUrl("sandbox"), "https://sandbox-api.flipkart.net");

  const authUrl = buildAuthorizationUrl({
    appId: "app-123",
    redirectUri: "https://autoflip.everonlab.in/api/flipkart/oauth/callback",
    state: "csrf-xyz",
    environment: "production",
  });
  assert.ok(authUrl.startsWith("https://api.flipkart.net/oauth-service/oauth/authorize?"));
  assert.ok(authUrl.includes("client_id=app-123"));
  assert.ok(authUrl.includes("response_type=code"));
  assert.ok(authUrl.includes("scope=Seller_Api"));
  assert.ok(authUrl.includes("state=csrf-xyz"));
});

test("buildFlipkartCreatePayload formats official Flipkart Listings v3 payload", () => {
  const payload = buildFlipkartCreatePayload({
    sku: "INTHERA-CREAM-50ML",
    product_id: "CRMHABCDEFGH1234",
    mrp: 499,
    selling_price: 349,
    inventory: 25,
    location_id: "WH_MAIN",
    hsn: "33049910",
    tax_code: "GST_18",
    listing_status: "ACTIVE",
    fulfillment_profile: "NON_FBF",
    dispatch_sla: 2,
    shipping_provider: "FLIPKART",
    procurement_type: "REGULAR",
    length: 10,
    breadth: 8,
    height: 6,
    weight: 0.15,
  });

  const entry = payload["INTHERA-CREAM-50ML"] as Record<string, unknown>;
  assert.ok(entry);
  assert.equal(entry.product_id, "CRMHABCDEFGH1234");
  assert.deepEqual(entry.price, { mrp: 499, selling_price: 349, currency: "INR" });
  assert.deepEqual(entry.tax, { hsn: "33049910", tax_code: "GST_18" });
  assert.equal(entry.listing_status, "ACTIVE");
  assert.deepEqual(entry.locations, [
    { id: "WH_MAIN", status: "ENABLED", inventory: 25 },
  ]);
  assert.ok(Array.isArray(entry.packages));
});
