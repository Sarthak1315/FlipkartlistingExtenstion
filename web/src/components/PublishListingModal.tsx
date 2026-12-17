"use client";

import { X } from "lucide-react";
import { useMemo, useState } from "react";
import {
  detailsToEdits,
  FULFILLMENT_PROFILES,
  PROCUREMENT_TYPES,
  SHIPPING_PROVIDERS,
  TAX_CODES,
  type FlipkartListingDetails,
  type ListingEdits,
} from "@/lib/flipkart-helpers";
import { PublishError, sendToFlipkart } from "@/lib/sync-client";
import { extractApiFields } from "@/lib/template-helpers";
import type { ListingRecord, ListingTemplate, SellerAccount } from "@/lib/types";

const INPUT = "mt-1 w-full rounded-xl border border-[#E5E2DC] bg-white px-3 py-2 text-sm";
const LABEL = "block text-xs font-semibold text-[#5B6270]";

type FormKey = keyof ListingEdits | "sku" | "product_title" | "category";
type FormValues = Partial<Record<FormKey, string>>;

interface Props {
  mode: "create" | "update";
  accounts: SellerAccount[];
  templates: ListingTemplate[];
  initialAccountId: string;
  /** The listing being edited, or the one being copied to another account. */
  source: ListingRecord | null;
  onClose: () => void;
  onSaved: (listing: ListingRecord, message: string) => void;
}

function toStrings(values: ListingEdits & { sku?: string }): FormValues {
  return Object.fromEntries(
    Object.entries(values)
      .filter(([, v]) => v !== undefined && v !== null && v !== "")
      .map(([k, v]) => [k, String(v)])
  );
}

/** Values already on the listing: what was captured in Seller Hub, then what Flipkart returned. */
function valuesFromListing(item: ListingRecord): FormValues {
  const own: ListingEdits = {
    product_id: item.flipkart_listing_id,
    mrp: item.mrp,
    selling_price: item.selling_price,
    inventory: item.stock_qty,
    hsn: item.hsn,
    tax_code: item.tax_code,
  };
  return {
    ...toStrings(extractApiFields(item.applied_fields ?? [])),
    ...toStrings(own),
    ...toStrings(detailsToEdits(item.api_raw as FlipkartListingDetails)),
    sku: item.sku,
    product_title: item.product_title,
    category: item.category,
  };
}

export function PublishListingModal({
  mode: initialMode,
  accounts,
  templates,
  initialAccountId,
  source,
  onClose,
  onSaved,
}: Props) {
  const [mode, setMode] = useState(initialMode);
  const [accountId, setAccountId] = useState(initialAccountId);
  const [templateId, setTemplateId] = useState("");
  // Only what the user typed. Everything else is derived, so switching account or
  // template refreshes the suggestions without losing typed values.
  const [touched, setTouched] = useState<FormValues>({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<{ text: string; problems: string[]; exists: boolean } | null>(
    null
  );

  const edited = initialMode === "update" ? source : null;
  const sourceLocations = useMemo(
    () => (edited?.api_raw as FlipkartListingDetails | undefined)?.locations ?? [],
    [edited]
  );

  const prefill = useMemo<FormValues>(() => {
    if (edited) {
      const here = sourceLocations.find((l) => l.id === edited.location_id) ?? sourceLocations[0];
      return {
        ...toStrings(detailsToEdits(edited.api_raw as FlipkartListingDetails)),
        sku: edited.sku,
        product_title: edited.product_title,
        category: edited.category,
        location_id: here?.id ?? edited.location_id,
        inventory: here?.inventory !== undefined ? String(here.inventory) : "",
      };
    }
    const account = accounts.find((a) => a.id === accountId);
    const template = templates.find((t) => t.id === templateId);
    return {
      fulfillment_profile: "NON_FBF",
      ...account?.listing_defaults,
      ...(template
        ? {
            ...toStrings(extractApiFields(template.fields)),
            product_title: template.summary?.product_title || template.name,
            category: template.category,
          }
        : {}),
      ...(source ? valuesFromListing(source) : {}),
      listing_status: "ACTIVE",
      // Locations belong to one seller, so never carry one over from another account.
      location_id: account?.listing_defaults.location_id ?? "",
    };
  }, [edited, source, sourceLocations, accounts, accountId, templates, templateId]);

  const values: FormValues = { ...prefill, ...touched };
  const field = (key: FormKey) => ({
    id: `publish-${key}`,
    value: values[key] ?? "",
    onChange: (
      e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
    ) => setTouched((prev) => ({ ...prev, [key]: e.target.value })),
  });

  const stockAt = (id?: string) => {
    const inventory = sourceLocations.find((l) => l.id === id)?.inventory;
    return inventory === undefined ? "" : String(inventory);
  };

  async function submit() {
    setError(null);
    const { sku = "", product_title, category, ...all } = values;
    let edits: ListingEdits = all;
    if (edited) {
      const before: FormValues = { ...prefill, inventory: stockAt(all.location_id) };
      edits = Object.fromEntries(
        Object.entries(all).filter(
          ([key, value]) => value !== "" && value !== (before[key as FormKey] ?? "")
        )
      );
      if (edits.inventory !== undefined) edits.location_id = all.location_id;
      else delete edits.location_id;
      if (!Object.keys(edits).length) {
        setError({ text: "Nothing has changed yet.", problems: [], exists: false });
        return;
      }
    }
    setSending(true);
    try {
      const { listing, warnings } = await sendToFlipkart({
        seller_account_id: accountId,
        mode,
        sku,
        edits,
        template_id: templateId || source?.template_id || null,
        product_title,
        category,
      });
      onSaved(
        listing,
        `${mode === "create" ? "Published" : "Updated"} "${sku}" on Flipkart.${
          warnings.length ? ` Flipkart warned: ${warnings.join(" ")}` : ""
        }`
      );
    } catch (err) {
      const known = err instanceof PublishError ? err : null;
      setError({
        text: err instanceof Error ? err.message : "Could not reach the server.",
        problems: known?.problems ?? [],
        exists: known?.code === "SKU_EXISTS",
      });
    } finally {
      setSending(false);
    }
  }

  const textField = (key: FormKey, label: string, className = "", readOnly = false) => (
    <div>
      <label className={LABEL} htmlFor={`publish-${key}`}>
        {label}
      </label>
      <input
        type="text"
        readOnly={readOnly}
        {...field(key)}
        className={`${INPUT} read-only:bg-[#F6F5F1] ${className}`}
      />
    </div>
  );
  const numberField = (key: FormKey, label: string, step = "1") => (
    <div>
      <label className={LABEL} htmlFor={`publish-${key}`}>
        {label}
      </label>
      <input type="number" min={0} step={step} {...field(key)} className={INPUT} />
    </div>
  );
  const selectField = (key: FormKey, label: string, options: string[]) => {
    const current = values[key] ?? "";
    return (
      <div>
        <label className={LABEL} htmlFor={`publish-${key}`}>
          {label}
        </label>
        <select {...field(key)} className={INPUT}>
          <option value="">Choose...</option>
          {[...new Set([...options, ...(current ? [current] : [])])].map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="publish-heading"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E5E2DC] bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between border-b border-[#E5E2DC] pb-3">
          <div>
            <h2 id="publish-heading" className="font-display text-lg font-bold">
              {mode === "create" ? "Publish to a Flipkart account" : "Update listing on Flipkart"}
            </h2>
            <p className="mt-0.5 text-xs text-[#5B6270]">
              {edited
                ? "Only the fields you change are sent. Blank fields stay as they are on Flipkart."
                : "The product must already exist on Flipkart (it needs an FSN). Create new products in Seller Hub with the extension first."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1 text-[#5B6270] hover:bg-[#F6F5F1]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="mt-4 space-y-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={LABEL} htmlFor="publish-account">
                Flipkart account *
              </label>
              <select
                id="publish-account"
                required
                disabled={edited !== null}
                value={accountId}
                onChange={(e) => {
                  setAccountId(e.target.value);
                  setMode(initialMode);
                  setError(null);
                }}
                className={`${INPUT} disabled:bg-[#F6F5F1]`}
              >
                <option value="">Select account...</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id} disabled={a.status === "paused"}>
                    {a.account_name}
                    {a.status === "paused" ? " (paused)" : a.has_app_secret ? "" : " (no API keys)"}
                  </option>
                ))}
              </select>
            </div>
            {!source && templates.length > 0 && (
              <div>
                <label className={LABEL} htmlFor="publish-template">
                  Fill from saved template
                </label>
                <select
                  id="publish-template"
                  value={templateId}
                  onChange={(e) => setTemplateId(e.target.value)}
                  className={INPUT}
                >
                  <option value="">None</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.template_code})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {textField("sku", "Seller SKU *", "font-mono", edited !== null)}
            {textField("product_id", "FSN / Product ID *", "font-mono", edited !== null)}
            {selectField("listing_status", "Status *", ["ACTIVE", "INACTIVE"])}
          </div>

          {!edited && (
            <div className="grid gap-3 sm:grid-cols-2">
              {textField("product_title", "Title (shown in this app only)")}
              {textField("category", "Category (shown in this app only)")}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-4">
            {numberField("mrp", "MRP (₹) *")}
            {numberField("selling_price", "Selling price (₹) *")}
            {numberField("inventory", "Stock *")}
            {sourceLocations.length > 1 ? (
              <div>
                <label className={LABEL} htmlFor="publish-location_id">
                  Location ID *
                </label>
                <select
                  id="publish-location_id"
                  value={values.location_id ?? ""}
                  onChange={(e) =>
                    setTouched((prev) => ({
                      ...prev,
                      location_id: e.target.value,
                      inventory: stockAt(e.target.value),
                    }))
                  }
                  className={`${INPUT} font-mono`}
                >
                  {sourceLocations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.id}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              textField("location_id", "Location ID *", "font-mono", sourceLocations.length === 1)
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            {textField("hsn", "HSN *", "font-mono")}
            {selectField("tax_code", "Tax code *", TAX_CODES)}
            {selectField("fulfillment_profile", "Fulfillment *", FULFILLMENT_PROFILES)}
            {numberField("dispatch_sla", "Dispatch SLA (days)")}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {selectField("shipping_provider", "Shipping by *", SHIPPING_PROVIDERS)}
            {selectField("procurement_type", "Procurement *", PROCUREMENT_TYPES)}
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            {numberField("length", "Length (cm)", "any")}
            {numberField("breadth", "Breadth (cm)", "any")}
            {numberField("height", "Height (cm)", "any")}
            {numberField("weight", "Weight (kg)", "any")}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {numberField("shipping_local", "Local delivery fee (₹)")}
            {numberField("shipping_zonal", "Zonal delivery fee (₹)")}
            {numberField("shipping_national", "National delivery fee (₹)")}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className={LABEL} htmlFor="publish-manufacturer">
                Manufacturer name and address *
              </label>
              <textarea rows={2} {...field("manufacturer")} className={INPUT} />
            </div>
            <div>
              <label className={LABEL} htmlFor="publish-packer">
                Packer name and address *
              </label>
              <textarea rows={2} {...field("packer")} className={INPUT} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            {textField("country_of_origin", "Country of origin *", "uppercase")}
            {textField("importer", "Importer (if not IN)")}
            <div>
              <label className={LABEL} htmlFor="publish-mfg_date">
                Manufacturing date
              </label>
              <input type="date" {...field("mfg_date")} className={INPUT} />
            </div>
            {numberField("shelf_life_months", "Shelf life (months)")}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
            >
              {error.problems.length > 1 ? (
                <ul className="list-disc space-y-0.5 pl-4">
                  {error.problems.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              ) : (
                error.text
              )}
              {error.exists && (
                <button
                  type="button"
                  onClick={() => {
                    setMode("update");
                    setError(null);
                  }}
                  className="mt-2 block rounded-lg border border-red-300 bg-white px-3 py-1.5 font-semibold"
                >
                  Switch to updating that listing with these values
                </button>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[#E5E2DC] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E5E2DC] px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending}
              className="rounded-xl bg-[#1D4ED8] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              {sending
                ? "Sending to Flipkart..."
                : mode === "create"
                  ? "Publish to Flipkart"
                  : "Update on Flipkart"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
