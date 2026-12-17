import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const FormEngine = require("../extension/lib/form-engine.js");

function createMockElement(tagName, props = {}) {
  const attrs = { ...(props.attributes || {}) };
  const listeners = {};
  const el = {
    tagName: tagName.toUpperCase(),
    nodeType: 1,
    type: props.type || "text",
    name: props.name || "",
    id: props.id || "",
    placeholder: props.placeholder || "",
    value: props.value ?? "",
    checked: Boolean(props.checked),
    required: Boolean(props.required),
    disabled: Boolean(props.disabled),
    multiple: Boolean(props.multiple),
    textContent: props.textContent ?? "",
    innerText: props.innerText ?? "",
    options: props.options || [],
    selectedOptions: props.selectedOptions || [],
    style: {},
    children: [],
    parentElement: props.parentElement || null,
    getAttribute(k) {
      return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null;
    },
    setAttribute(k, v) {
      attrs[k] = String(v);
    },
    closest() {
      return props.closestResult || null;
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    addEventListener(evt, fn) {
      listeners[evt] = listeners[evt] || [];
      listeners[evt].push(fn);
    },
    dispatchEvent(evt) {
      el._dispatchedEvents = el._dispatchedEvents || [];
      el._dispatchedEvents.push(evt.type);
      return true;
    },
    click() {
      el._clicked = true;
    },
  };
  el.ownerDocument = null;
  return el;
}

function createMockDocument(elements) {
  const doc = {
    defaultView: {
      getComputedStyle: () => ({ display: "block", visibility: "visible" }),
      Event: class MockEvent {
        constructor(type) {
          this.type = type;
        }
      },
      HTMLInputElement: { prototype: {} },
      HTMLTextAreaElement: { prototype: {} },
      HTMLSelectElement: { prototype: {} },
    },
    querySelectorAll(selector) {
      if (selector.includes('input[type="radio"]')) {
        const m = selector.match(/name="([^"]+)"/);
        const name = m ? m[1] : "";
        return elements.filter(
          (e) => e.tagName === "INPUT" && e.type === "radio" && e.name === name
        );
      }
      return elements;
    },
    querySelector(selector) {
      if (selector.startsWith('label[for="')) {
        const id = selector.slice(11, -2);
        return elements.find((e) => e.tagName === "LABEL" && e.htmlFor === id) || null;
      }
      return null;
    },
    getElementById(id) {
      return elements.find((e) => e.id === id) || null;
    },
  };
  elements.forEach((el) => {
    el.ownerDocument = doc;
  });
  return doc;
}

test("manifest.json is valid MV3 and points to existing files", () => {
  const manifestPath = path.resolve("extension/manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.ok(fs.existsSync(path.resolve("extension", manifest.background.service_worker)));
  assert.ok(fs.existsSync(path.resolve("extension", manifest.action.default_popup)));
  for (const iconPath of Object.values(manifest.icons)) {
    assert.ok(fs.existsSync(path.resolve("extension", iconPath)), `Missing icon: ${iconPath}`);
  }
});

test("captureFormFields captures inputs, selects, textareas, checkboxes, radios, and extracts summary", () => {
  const titleInput = createMockElement("input", {
    type: "text",
    name: "product_title",
    value: "Cotton Crew Neck T-Shirt",
    attributes: { "aria-label": "Product Title", "data-testid": "title-input" },
  });
  const skuInput = createMockElement("input", {
    type: "text",
    name: "seller_sku_id",
    value: "TEE-BLK-M",
    attributes: { "aria-label": "Seller SKU ID" },
  });
  const priceInput = createMockElement("input", {
    type: "number",
    name: "selling_price",
    value: "499",
    attributes: { "aria-label": "Your Selling Price" },
  });
  const descTextarea = createMockElement("textarea", {
    name: "description",
    value: "100% combed cotton tee",
    attributes: { "aria-label": "Description" },
  });
  const gstSelect = createMockElement("select", {
    name: "tax_code",
    value: "GST_5",
    options: [
      { value: "GST_5", text: "5% GST" },
      { value: "GST_12", text: "12% GST" },
    ],
    selectedOptions: [{ value: "GST_5", text: "5% GST" }],
    attributes: { "aria-label": "GST" },
  });
  const codCheckbox = createMockElement("input", {
    type: "checkbox",
    name: "cod_available",
    checked: true,
    attributes: { "aria-label": "Cash on Delivery" },
  });
  const radioNew = createMockElement("input", {
    type: "radio",
    name: "condition",
    value: "NEW",
    checked: true,
    attributes: { "aria-label": "Brand New" },
  });
  const radioRefurb = createMockElement("input", {
    type: "radio",
    name: "condition",
    value: "REFURB",
    checked: false,
    attributes: { "aria-label": "Refurbished" },
  });

  const doc = createMockDocument([
    titleInput,
    skuInput,
    priceInput,
    descTextarea,
    gstSelect,
    codCheckbox,
    radioNew,
    radioRefurb,
  ]);

  const fields = FormEngine.captureFormFields(doc);
  assert.equal(fields.length, 7);

  const summary = FormEngine.extractSummary(fields);
  assert.equal(summary.product_title, "Cotton Crew Neck T-Shirt");
  assert.equal(summary.sku, "TEE-BLK-M");
  assert.equal(summary.selling_price, "499");
});

test("applyTemplateFields fills matched fields and dispatches input/change/blur events", async () => {
  const titleInput = createMockElement("input", {
    type: "text",
    name: "product_title",
    value: "",
    attributes: { "aria-label": "Product Title", "data-testid": "title-input" },
  });
  const descTextarea = createMockElement("textarea", {
    name: "description",
    value: "",
    attributes: { "aria-label": "Description" },
  });
  const gstSelect = createMockElement("select", {
    name: "tax_code",
    value: "",
    options: [
      { value: "GST_5", text: "5% GST" },
      { value: "GST_12", text: "12% GST" },
    ],
    attributes: { "aria-label": "GST" },
  });
  const codCheckbox = createMockElement("input", {
    type: "checkbox",
    name: "cod_available",
    checked: false,
    attributes: { "aria-label": "Cash on Delivery" },
  });

  const doc = createMockDocument([titleInput, descTextarea, gstSelect, codCheckbox]);

  const templateFields = [
    {
      key: "product_title",
      label: "Product Title",
      tag: "input",
      inputType: "text",
      dataTestId: "title-input",
      value: "Cotton Crew Neck T-Shirt",
      included: true,
    },
    {
      key: "description",
      label: "Description",
      tag: "textarea",
      name: "description",
      value: "100% combed cotton tee",
      included: true,
    },
    {
      key: "tax_code",
      label: "GST",
      tag: "select",
      name: "tax_code",
      value: "GST_12",
      displayText: "12% GST",
      included: true,
    },
    {
      key: "cod_available",
      label: "Cash on Delivery",
      tag: "input",
      inputType: "checkbox",
      name: "cod_available",
      value: true,
      included: true,
    },
    {
      key: "ignored_field",
      label: "Ignored Field",
      tag: "input",
      value: "Should skip",
      included: false,
    },
  ];

  const result = await FormEngine.applyTemplateFields(doc, templateFields);
  assert.equal(result.totalIncluded, 4);
  assert.equal(result.matchedCount, 4);
  assert.equal(result.skippedFields.length, 0);
  assert.equal(titleInput.value, "Cotton Crew Neck T-Shirt");
  assert.equal(descTextarea.value, "100% combed cotton tee");
  assert.equal(gstSelect.value, "GST_12");
  assert.equal(codCheckbox.checked, true);
  assert.deepEqual(titleInput._dispatchedEvents, ["input", "change", "blur"]);
});

test("parseFlipkartUrl and detectFlipkartStep detect Vertical, Brand, and Details steps", () => {
  const step1 = FormEngine.detectFlipkartStep(
    { body: { textContent: "Select The Vertical For Your Product" }, querySelectorAll: () => [] },
    "https://seller.flipkart.com/index.html#dashboard/addListings/single"
  );
  assert.equal(step1.step, "vertical");

  const step2 = FormEngine.detectFlipkartStep(
    { body: { textContent: "Check for the Brand you want to sell" }, querySelectorAll: () => [] },
    "https://seller.flipkart.com/index.html#dashboard/addListings/single?vertical=moisturizer_cream&vid=4303"
  );
  assert.equal(step2.step, "brand");
  assert.equal(step2.parsed.vertical, "moisturizer_cream");
  assert.equal(step2.parsed.vid, "4303");

  const step3 = FormEngine.detectFlipkartStep(
    { body: { textContent: "Add Product Details" }, querySelectorAll: () => [] },
    "https://seller.flipkart.com/index.html#dashboard/addListings/single?brand=Inthera&vertical=moisturizer_cream&requestId=REQ6OXX&vid=4303"
  );
  assert.equal(step3.step, "details");
  assert.equal(step3.parsed.brand, "Inthera");
});

test("extractSummary falls back to Model Name or Brand + Vertical when Product Title input is absent", () => {
  const fromModel = FormEngine.extractSummary(
    [{ label: "Model Name", key: "model_name", value: "sada" }],
    { brand: "Inthera", vertical_name: "Moisturizer Cream" }
  );
  assert.equal(fromModel.product_title, "sada");

  const fromMeta = FormEngine.extractSummary([], {
    brand: "Inthera",
    vertical_name: "Moisturizer Cream",
  });
  assert.equal(fromMeta.product_title, "Inthera Moisturizer Cream");
});


