import test from "node:test";
import assert from "node:assert/strict";
import {
  extractApiFields,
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

/** Mirrors a real Seller Hub price tab, where only the dropdowns have names. */
function priceTab() {
  const fields: { label: string; name?: string; tag: string; value: string }[] = [
    { label: "string", tag: "input", value: "" },
  ];
  const input = (value: string) =>
    fields.push({ label: `Input ${fields.length + 1}`, tag: "input", value });
  const dropdown = (name: string, value: string) =>
    fields.push({ label: "Select One", name: `${name}_0_value`, tag: "input", value });
  fields.push({ label: "Which keywords are missing from my top SKU?", tag: "custom-select", value: "add" });
  input("FOOT-CREAM-1");
  fields.push({ label: "Search", tag: "input", value: "" });
  dropdown("listing_status", "Active");
  ["149", "50"].forEach(input);
  dropdown("minimum_order_quantity", "1");
  dropdown("service_profile", "Seller");
  dropdown("procurement_type", "instock");
  ["1", "1000"].forEach(input);
  dropdown("shipping_provider", "Flipkart");
  ["0", "0", "0", "10", "11", "12", "0.1", "27121090", "0"].forEach(input);
  dropdown("tax_code", "GST_18");
  dropdown("country_of_origin", "India");
  ["Inthera Care", "Packer Ltd", "2026-12-15", "24"].forEach(input);
  return fields;
}

test("extractApiFields reads unnamed Seller Hub inputs by position", () => {
  const out = extractApiFields(sanitizeCapturedFields(priceTab()));
  assert.deepEqual(out, {
    sku: "FOOT-CREAM-1",
    mrp: "149",
    selling_price: "50",
    dispatch_sla: "1",
    inventory: "1000",
    shipping_local: "0",
    shipping_zonal: "0",
    shipping_national: "0",
    length: "10",
    breadth: "11",
    height: "12",
    weight: "0.1",
    hsn: "27121090",
    country_of_origin: "IN",
    manufacturer: "Inthera Care",
    packer: "Packer Ltd",
    mfg_date: "2026-12-15",
    shelf_life_months: "24",
    tax_code: "GST_18",
    shipping_provider: "FLIPKART",
    procurement_type: "REGULAR",
  });
});

test("extractApiFields skips a group instead of guessing when the form has changed", () => {
  const fields = priceTab();
  const status = fields.findIndex((f) => f.name === "listing_status_0_value");
  fields.splice(status + 1, 0, { label: "Input 99", tag: "input", value: "777" });
  const out = extractApiFields(sanitizeCapturedFields(fields));
  assert.equal(out.mrp, undefined);
  assert.equal(out.selling_price, undefined);
  assert.equal(out.sku, "FOOT-CREAM-1");
  assert.deepEqual(extractApiFields([]), {});
});

test("the summary uses the real SKU, not Seller Hub's prompt text", () => {
  const summary = extractSummaryFromFields(sanitizeCapturedFields(priceTab()));
  assert.equal(summary.sku, "FOOT-CREAM-1");
  assert.equal(summary.mrp, 149);
  assert.equal(summary.selling_price, 50);
  assert.equal(summary.stock_qty, 1000);
  assert.equal(summary.hsn, "27121090");
});

test("parseOptionalNumber and parseOptionalInt handle empty and currency strings", () => {
  assert.equal(parseOptionalNumber(""), null);
  assert.equal(parseOptionalNumber("₹1,499.50"), 1499.5);
  assert.equal(parseOptionalInt("25.4"), 25);
});
