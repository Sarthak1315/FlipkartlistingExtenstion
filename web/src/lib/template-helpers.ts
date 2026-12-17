import type { ListingEdits } from "./flipkart-helpers";
import type { CapturedField, TemplateSummary } from "./types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

export function normalizeTemplateCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function generateTemplateCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `TPL-${suffix}`;
}

export function parseOptionalNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number") return Number.isFinite(val) ? val : null;
  const cleaned = String(val).replace(/[^0-9.-]/g, "");
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseOptionalInt(val: unknown): number | null {
  const num = parseOptionalNumber(val);
  return num === null ? null : Math.round(num);
}

const COUNTRY_CODES: Record<string, string> = {
  india: "IN",
  china: "CN",
  "united states": "US",
  "united states of america": "US",
  "united kingdom": "GB",
  "south korea": "KR",
  japan: "JP",
  taiwan: "TW",
  thailand: "TH",
  vietnam: "VN",
  germany: "DE",
  france: "FR",
  italy: "IT",
  bangladesh: "BD",
};

/**
 * Reads API values from a captured Seller Hub "Price, Stock and Shipping" tab.
 *
 * Seller Hub gives the SKU, price, stock, package, HSN and address inputs no name or
 * label (they are captured as "Input 6", "Input 9", ...). They do sit in a fixed order
 * between dropdowns that are named, so each group is read by position, and only when the
 * number of inputs found is exactly what that group should hold. If Flipkart changes the
 * form the group is skipped and the value is left blank rather than guessed.
 */
export function extractApiFields(fields: CapturedField[]): ListingEdits & { sku?: string } {
  const anchor = fields.find((f) => f.name === "listing_status_0_value");
  if (!anchor) return {};
  const tab = fields.filter((f) => (f.tabName ?? "") === (anchor.tabName ?? ""));
  const at = (name: string) => tab.findIndex((f) => f.name === `${name}_0_value`);
  const valueAt = (name: string) => {
    const field = tab[at(name)];
    return field ? String(field.displayText || field.value || "").trim() : "";
  };
  /** Unnamed plain inputs between two positions. */
  const between = (from: number, to: number) =>
    from < 0 || to <= from
      ? []
      : tab
          .slice(from + 1, to)
          .filter((f) => f.tag === "input" && !f.name && /^input \d+$/i.test(f.label))
          .map((f) => (typeof f.value === "string" ? f.value.trim() : ""));

  const out: ListingEdits & { sku?: string } = {};
  const set = (key: keyof ListingEdits | "sku", value: string | undefined) => {
    if (value) out[key] = value;
  };

  const status = at("listing_status");
  const minimumOrder = at("minimum_order_quantity");
  const procurement = at("procurement_type");
  const shipping = at("shipping_provider");
  const tax = at("tax_code");
  const country = at("country_of_origin");

  const beforeStatus = between(0, status);
  if (beforeStatus.length === 1) set("sku", beforeStatus[0]);

  const prices = between(status, minimumOrder);
  if (prices.length === 2) {
    set("mrp", prices[0]);
    set("selling_price", prices[1]);
  }

  const stock = between(procurement, shipping);
  if (stock.length === 2) {
    set("dispatch_sla", stock[0]);
    set("inventory", stock[1]);
  }

  // Local, zonal, national fee; length, breadth, height, weight; HSN; luxury cess.
  const shippingAndTax = between(shipping, tax);
  if (shippingAndTax.length === 9) {
    const keys = [
      "shipping_local",
      "shipping_zonal",
      "shipping_national",
      "length",
      "breadth",
      "height",
      "weight",
      "hsn",
    ] as const;
    keys.forEach((key, i) => set(key, shippingAndTax[i]));
  }

  if (country >= 0) {
    const origin = valueAt("country_of_origin");
    set(
      "country_of_origin",
      /^[A-Z]{2}$/.test(origin) ? origin : COUNTRY_CODES[origin.toLowerCase()]
    );
    // Manufacturer, packer, [importer], manufacturing date, shelf life in months.
    const rest = between(country, tab.length);
    const dateIndex = rest.findIndex((v) => /^\d{4}-\d{2}-\d{2}$/.test(v));
    const people = dateIndex >= 0 ? rest.slice(0, dateIndex) : rest;
    if (people.length === 2 || people.length === 3) {
      set("manufacturer", people[0]);
      set("packer", people[1]);
      set("importer", people[2]);
    }
    if (dateIndex >= 0) {
      set("mfg_date", rest[dateIndex]);
      if (/^\d{1,2}$/.test(rest[dateIndex + 1] ?? "")) {
        set("shelf_life_months", rest[dateIndex + 1]);
      }
    }
  }

  const taxCode = valueAt("tax_code");
  if (/^GST_/i.test(taxCode)) set("tax_code", taxCode);

  const provider = valueAt("shipping_provider").toLowerCase();
  if (provider.includes("flipkart") && /self|seller/.test(provider)) {
    set("shipping_provider", "FLIPKART_SELLER");
  } else if (provider.includes("flipkart")) set("shipping_provider", "FLIPKART");
  else if (/self|seller/.test(provider)) set("shipping_provider", "SELLER");

  const procurementType = valueAt("procurement_type").toLowerCase().replace(/[^a-z]/g, "");
  const procurementCodes: Record<string, string> = {
    instock: "REGULAR",
    regular: "REGULAR",
    express: "EXPRESS",
    domestic: "DOMESTIC",
    domesticprocurement: "DOMESTIC",
    international: "INTERNATIONAL",
    internationalprocurement: "INTERNATIONAL",
    madetoorder: "MADE_TO_ORDER",
  };
  set("procurement_type", procurementCodes[procurementType]);

  return out;
}

/**
 * Extracts high-signal summary attributes (SKU, Title, Brand, Price, Stock, etc.)
 * from arbitrary captured Flipkart Seller Hub fields.
 */
export function extractSummaryFromFields(
  fields: CapturedField[],
  existing?: Partial<TemplateSummary>
): TemplateSummary {
  const summary: TemplateSummary = { ...existing };

  const findVal = (patterns: RegExp[]): string | undefined => {
    for (const pattern of patterns) {
      const match = fields.find((f) => {
        // Seller Hub page chrome ("... top SKU?" prompts) is captured as custom selects.
        if (f.included === false || f.tag === "custom-select") return false;
        const haystack = `${f.label || ""} ${f.name || ""} ${f.key || ""} ${f.placeholder || ""}`.toLowerCase();
        return pattern.test(haystack);
      });
      if (match && typeof match.value === "string" && match.value.trim()) {
        return match.value.trim();
      }
      if (match && match.displayText && match.displayText.trim()) {
        return match.displayText.trim();
      }
    }
    return undefined;
  };

  if (!summary.sku) {
    summary.sku = findVal([/\bseller\s*sku\b/, /\bsku\s*id\b/, /\bsku\b/]);
  }
  if (!summary.product_title) {
    summary.product_title = findVal([/\bproduct\s*title\b/, /\btitle\b/, /\bproduct\s*name\b/]);
  }
  if (!summary.brand) {
    summary.brand = findVal([/\bbrand\b/]);
  }
  if (!summary.category) {
    summary.category = findVal([/\bvertical\b/, /\bcategory\b/, /\bproduct\s*type\b/]);
  }
  if (summary.mrp === undefined) {
    summary.mrp = parseOptionalNumber(findVal([/\bmrp\b/, /\bmaximum\s*retail\s*price\b/]));
  }
  if (summary.selling_price === undefined) {
    summary.selling_price = parseOptionalNumber(
      findVal([/\bselling\s*price\b/, /\byour\s*selling\s*price\b/, /\bprice\b/])
    );
  }
  if (summary.stock_qty === undefined) {
    summary.stock_qty = parseOptionalInt(
      findVal([/\bstock\b/, /\binventory\b/, /\bquantity\b/, /\bqty\b/])
    );
  }
  if (!summary.hsn) {
    summary.hsn = findVal([/\bhsn\b/]);
  }
  if (!summary.gst_percent) {
    summary.gst_percent = findVal([/\bgst\b/, /\btax\s*code\b/]);
  }
  if (!summary.flipkart_listing_id) {
    summary.flipkart_listing_id = findVal([/\bfsn\b/, /\blisting\s*id\b/]);
  }

  const api = extractApiFields(fields);
  if (!summary.sku) summary.sku = api.sku;
  if (!summary.mrp) summary.mrp = parseOptionalNumber(api.mrp);
  if (!summary.selling_price) summary.selling_price = parseOptionalNumber(api.selling_price);
  if (!summary.stock_qty && summary.stock_qty !== 0) {
    summary.stock_qty = parseOptionalInt(api.inventory);
  }
  if (!summary.hsn) summary.hsn = api.hsn ? String(api.hsn) : undefined;
  if (!summary.gst_percent) {
    summary.gst_percent = api.tax_code ? String(api.tax_code) : undefined;
  }

  return summary;
}

export function sanitizeCapturedFields(rawFields: unknown): CapturedField[] {
  if (!Array.isArray(rawFields)) return [];
  const result: CapturedField[] = [];
  for (const item of rawFields) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const label = String(obj.label ?? obj.name ?? obj.key ?? "").trim();
    const key = String(obj.key ?? (label.toLowerCase().replace(/[^a-z0-9]+/g, "_") || `field_${result.length + 1}`));
    const tag = (
      ["input", "textarea", "select", "contenteditable", "custom-select"].includes(String(obj.tag))
        ? String(obj.tag)
        : "input"
    ) as CapturedField["tag"];

    let value: CapturedField["value"] = "";
    if (typeof obj.value === "boolean") {
      value = obj.value;
    } else if (Array.isArray(obj.value)) {
      value = obj.value.map((v) => String(v));
    } else if (obj.value !== undefined && obj.value !== null) {
      value = String(obj.value);
    }

    result.push({
      key,
      label: label || key,
      tabName: obj.tabName ? String(obj.tabName) : undefined,
      section: obj.section ? String(obj.section) : undefined,
      tag,
      inputType: obj.inputType ? String(obj.inputType) : undefined,
      name: obj.name ? String(obj.name) : undefined,
      elementId: obj.elementId ? String(obj.elementId) : undefined,
      dataTestId: obj.dataTestId ? String(obj.dataTestId) : undefined,
      ariaLabel: obj.ariaLabel ? String(obj.ariaLabel) : undefined,
      placeholder: obj.placeholder ? String(obj.placeholder) : undefined,
      cssPath: obj.cssPath ? String(obj.cssPath) : undefined,
      value,
      displayText: obj.displayText ? String(obj.displayText) : undefined,
      required: Boolean(obj.required),
      included: obj.included === false ? false : true,
    });
  }
  return result;
}
