"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CopyPlus,
  ExternalLink,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { CapturedField, ListingTemplate, SellerAccount } from "@/lib/types";
import { CopyIdBadge } from "./CopyIdBadge";

interface TemplatesClientProps {
  initialTemplates: ListingTemplate[];
  accounts: SellerAccount[];
}

const DEFAULT_MANUAL_FIELDS: Array<{ label: string; key: string; tag: CapturedField["tag"]; value: string }> = [
  { label: "Product Title", key: "product_title", tag: "input", value: "" },
  { label: "Seller SKU ID", key: "seller_sku_id", tag: "input", value: "" },
  { label: "Brand", key: "brand", tag: "input", value: "" },
  { label: "MRP", key: "mrp", tag: "input", value: "" },
  { label: "Your Selling Price", key: "selling_price", tag: "input", value: "" },
  { label: "Stock", key: "stock", tag: "input", value: "" },
  { label: "HSN", key: "hsn", tag: "input", value: "" },
  { label: "Description", key: "description", tag: "textarea", value: "" },
];

export function TemplatesClient({
  initialTemplates,
  accounts,
}: TemplatesClientProps) {
  const router = useRouter();
  const [templates, setTemplates] = useState<ListingTemplate[]>(initialTemplates);
  const [query, setQuery] = useState("");
  const [accountFilter, setAccountFilter] = useState("all");
  const [showCreate, setShowCreate] = useState(false);

  // Create modal state
  const [name, setName] = useState("");
  const [customCode, setCustomCode] = useState("");
  const [sellerAccountId, setSellerAccountId] = useState(
    accounts.find((a) => a.is_default)?.id ?? ""
  );
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [manualFields, setManualFields] = useState(DEFAULT_MANUAL_FIELDS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((t) => {
      if (accountFilter !== "all" && (t.seller_account_id ?? "") !== accountFilter) {
        return false;
      }
      if (!q) return true;
      return (
        t.template_code.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.brand.toLowerCase().includes(q) ||
        (t.summary?.sku ?? "").toLowerCase().includes(q)
      );
    });
  }, [templates, query, accountFilter]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const fieldsPayload: CapturedField[] = manualFields
        .filter((f) => f.label.trim())
        .map((f) => ({
          key: f.key.trim() || f.label.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
          label: f.label.trim(),
          tag: f.tag,
          inputType: f.tag === "input" ? "text" : undefined,
          value: f.value,
          included: true,
        }));

      const res = await fetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          template_code: customCode.trim() || undefined,
          seller_account_id: sellerAccountId || null,
          category: category.trim(),
          brand: brand.trim(),
          fields: fieldsPayload,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to save template.");
        return;
      }
      setTemplates((prev) => [json.template, ...prev]);
      setShowCreate(false);
      setName("");
      setCustomCode("");
      setCategory("");
      setBrand("");
      setManualFields(DEFAULT_MANUAL_FIELDS);
      router.refresh();
    } catch {
      setError("Network error while creating template.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDuplicate(tpl: ListingTemplate) {
    const res = await fetch("/api/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: `${tpl.name} (Copy)`,
        seller_account_id: tpl.seller_account_id,
        category: tpl.category,
        brand: tpl.brand,
        source_url: tpl.source_url,
        fields: tpl.fields,
        summary: tpl.summary,
      }),
    });
    const json = await res.json();
    if (res.ok && json.template) {
      setTemplates((prev) => [json.template, ...prev]);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this saved template? Existing logged listings will keep their snapshot.")) {
      return;
    }
    const res = await fetch(`/api/templates/${id}`, { method: "DELETE" });
    if (res.ok) {
      setTemplates((prev) => prev.filter((t) => t.id !== id));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            Saved Listing Templates
          </h1>
          <p className="mt-1 text-sm text-[#5B6270]">
            Each saved template gets a unique Template ID. Enter that ID in the Chrome extension to autofill any Flipkart listing.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1E40AF]"
        >
          <Plus className="h-4 w-4" />
          New Manual Template
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E5E2DC] bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5B6270]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by Template ID (TPL-...), name, brand, category, or SKU..."
            className="w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] py-2 pr-3 pl-9 text-sm outline-none focus:border-[#1D4ED8] focus:bg-white"
          />
        </div>
        <select
          value={accountFilter}
          onChange={(e) => setAccountFilter(e.target.value)}
          className="rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 text-sm outline-none focus:border-[#1D4ED8]"
        >
          <option value="all">All Seller Accounts</option>
          {accounts.map((acc) => (
            <option key={acc.id} value={acc.id}>
              {acc.account_name}
            </option>
          ))}
        </select>
      </div>

      {/* Template Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D6D2C9] bg-white p-12 text-center">
          <p className="font-display text-base font-bold text-[#14171F]">
            No matching templates found
          </p>
          <p className="mt-1 text-sm text-[#5B6270]">
            Capture a Flipkart Seller Hub listing form with the extension or click &ldquo;New Manual Template&rdquo;.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((tpl) => {
            const fieldCount = Array.isArray(tpl.fields) ? tpl.fields.length : 0;
            return (
              <div
                key={tpl.id}
                className="flex flex-col justify-between rounded-2xl border border-[#E5E2DC] bg-white p-5 transition hover:border-[#C8C3B8] hover:shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <CopyIdBadge code={tpl.template_code} />
                    <span className="rounded-full bg-[#F6F5F1] px-2.5 py-0.5 text-[11px] font-semibold text-[#5B6270]">
                      {fieldCount} fields
                    </span>
                  </div>

                  <Link
                    href={`/templates/${tpl.id}`}
                    className="mt-3 block font-display text-lg font-bold text-[#14171F] hover:text-[#1D4ED8]"
                  >
                    {tpl.name}
                  </Link>

                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#5B6270]">
                    {tpl.category && <span>Category: {tpl.category}</span>}
                    {tpl.brand && <span>Brand: {tpl.brand}</span>}
                    {tpl.seller_accounts?.account_name && (
                      <span>Store: {tpl.seller_accounts.account_name}</span>
                    )}
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-[#F6F5F1] p-3 text-xs">
                    <div>
                      <div className="text-[10px] font-semibold uppercase text-[#5B6270]">
                        SKU
                      </div>
                      <div className="mt-0.5 truncate font-mono font-medium">
                        {tpl.summary?.sku || "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase text-[#5B6270]">
                        Price
                      </div>
                      <div className="mt-0.5 font-semibold">
                        {tpl.summary?.selling_price != null
                          ? `₹${tpl.summary.selling_price}`
                          : "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold uppercase text-[#5B6270]">
                        Reuses
                      </div>
                      <div className="mt-0.5 font-semibold">{tpl.usage_count ?? 0}</div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#E5E2DC] pt-3">
                  <Link
                    href={`/templates/${tpl.id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
                  >
                    Edit Fields <ExternalLink className="h-3 w-3" />
                  </Link>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleDuplicate(tpl)}
                      title="Duplicate template"
                      className="rounded-lg p-1.5 text-[#5B6270] hover:bg-[#F6F5F1] hover:text-[#14171F]"
                    >
                      <CopyPlus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(tpl.id)}
                      title="Delete template"
                      className="rounded-lg p-1.5 text-[#5B6270] hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Template Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E5E2DC] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-4">
              <h2 className="font-display text-lg font-bold">
                Create Manual Listing Template
              </h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1 text-[#5B6270] hover:bg-[#F6F5F1]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Template Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Wireless Earbuds Standard"
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 text-sm outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Custom Template ID (optional)
                  </label>
                  <input
                    type="text"
                    value={customCode}
                    onChange={(e) => setCustomCode(e.target.value)}
                    placeholder="Auto-generated e.g. TPL-7K9M2X"
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 font-mono text-sm uppercase outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Seller Account
                  </label>
                  <select
                    value={sellerAccountId}
                    onChange={(e) => setSellerAccountId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 text-sm outline-none focus:border-[#1D4ED8]"
                  >
                    <option value="">Any / Unassigned</option>
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.account_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Category / Vertical
                  </label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="e.g. Headphones"
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 text-sm outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Brand
                  </label>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="e.g. SoundCore"
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 text-sm outline-none focus:border-[#1D4ED8] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#5B6270]">
                    Form Fields (matched by label/name during autofill)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setManualFields((prev) => [
                        ...prev,
                        { label: "", key: "", tag: "input", value: "" },
                      ])
                    }
                    className="text-xs font-semibold text-[#1D4ED8] hover:underline"
                  >
                    + Add Field
                  </button>
                </div>
                <div className="mt-2 space-y-2">
                  {manualFields.map((field, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={field.label}
                        onChange={(e) => {
                          const val = e.target.value;
                          setManualFields((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, label: val } : item
                            )
                          );
                        }}
                        placeholder="Field Label"
                        className="col-span-4 rounded-lg border border-[#E5E2DC] px-2.5 py-1.5 text-xs"
                      />
                      <select
                        value={field.tag}
                        onChange={(e) => {
                          const val = e.target.value as CapturedField["tag"];
                          setManualFields((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, tag: val } : item
                            )
                          );
                        }}
                        className="col-span-3 rounded-lg border border-[#E5E2DC] px-2 py-1.5 text-xs"
                      >
                        <option value="input">Input</option>
                        <option value="select">Dropdown</option>
                        <option value="textarea">Textarea</option>
                      </select>
                      <input
                        type="text"
                        value={field.value}
                        onChange={(e) => {
                          const val = e.target.value;
                          setManualFields((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, value: val } : item
                            )
                          );
                        }}
                        placeholder="Default value"
                        className="col-span-4 rounded-lg border border-[#E5E2DC] px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setManualFields((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="col-span-1 flex items-center justify-center rounded-lg text-[#5B6270] hover:bg-red-50 hover:text-red-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E5E2DC] pt-4">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-[#E5E2DC] px-4 py-2 text-xs font-semibold text-[#14171F]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#1D4ED8] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Template to DB"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
