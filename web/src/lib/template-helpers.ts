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
        if (f.included === false) return false;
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
