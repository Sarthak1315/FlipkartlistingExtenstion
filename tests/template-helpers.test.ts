import test from "node:test";
import assert from "node:assert/strict";
import {
  extractSummaryFromFields,
  generateTemplateCode,
  isUuid,
  normalizeTemplateCode,
  parseOptionalInt,
  parseOptionalNumber,
  sanitizeCapturedFields,
} from "../web/src/lib/template-helpers.ts";

test("generateTemplateCode generates TPL-XXXXXX format", () => {
  const code = generateTemplateCode();
  assert.match(code, /^TPL-[A-Z2-9]{6}$/);
});

test("normalizeTemplateCode trims and uppercases", () => {
  assert.equal(normalizeTemplateCode("  tpl-ab12cd "), "TPL-AB12CD");
});

test("isUuid validates standard UUIDs", () => {
  assert.equal(isUuid("550e8400-e29b-41d4-a716-446655440000"), true);
  assert.equal(isUuid("TPL-7K9M2X"), false);
});

test("sanitizeCapturedFields normalizes mixed field inputs", () => {
  const fields = sanitizeCapturedFields([
    { label: "Product Title", tag: "input", value: "Running Shoes" },
    { label: "COD Enabled", tag: "input", inputType: "checkbox", value: true },
    { label: "Ignored", tag: "unknown", value: 123, included: false },
  ]);
  assert.equal(fields.length, 3);
  assert.equal(fields[0].included, true);
  assert.equal(fields[1].value, true);
  assert.equal(fields[2].tag, "input");
  assert.equal(fields[2].included, false);
});

test("extractSummaryFromFields pulls key product attributes", () => {
  const fields = sanitizeCapturedFields([
    { label: "Product Title", tag: "input", value: "Wireless Mouse" },
    { label: "Seller SKU ID", tag: "input", value: "WM-100" },
    { label: "Brand", tag: "input", value: "TechGear" },
    { label: "MRP", tag: "input", value: "₹1,299" },
    { label: "Your Selling Price", tag: "input", value: "799" },
    { label: "Stock", tag: "input", value: "42" },
    { label: "FSN", tag: "input", value: "MSCF88921X" },
  ]);
  const summary = extractSummaryFromFields(fields);
  assert.equal(summary.product_title, "Wireless Mouse");
  assert.equal(summary.sku, "WM-100");
  assert.equal(summary.brand, "TechGear");
  assert.equal(summary.mrp, 1299);
  assert.equal(summary.selling_price, 799);
  assert.equal(summary.stock_qty, 42);
  assert.equal(summary.flipkart_listing_id, "MSCF88921X");
});

test("parseOptionalNumber and parseOptionalInt handle empty and currency strings", () => {
  assert.equal(parseOptionalNumber(""), null);
  assert.equal(parseOptionalNumber("₹1,499.50"), 1499.5);
  assert.equal(parseOptionalInt("25.4"), 25);
});
