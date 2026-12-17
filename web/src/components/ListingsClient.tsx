"use client";

import Link from "next/link";
import {
  Download,
  Eye,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import type {
  ListingRecord,
  ListingStatus,
  ListingTemplate,
  SellerAccount,
} from "@/lib/types";
import { CopyIdBadge } from "./CopyIdBadge";

interface ListingsClientProps {
  initialListings: ListingRecord[];
  accounts: SellerAccount[];
  templates: Pick<ListingTemplate, "id" | "template_code" | "name">[];
}

const STATUS_OPTIONS: ListingStatus[] = [
  "listed",
  "qc_pending",
  "draft",
  "failed",
  "archived",
];

const STATUS_BADGE: Record<string, string> = {
  listed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  draft: "bg-stone-100 text-stone-700 border-stone-200",
  qc_pending: "bg-amber-50 text-amber-700 border-amber-200",
  failed: "bg-red-50 text-red-700 border-red-200",
  archived: "bg-slate-100 text-slate-600 border-slate-200",
};

export function ListingsClient({
  initialListings,
  accounts,
  templates,
}: ListingsClientProps) {
  const [listings, setListings] = useState<ListingRecord[]>(initialListings);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [accountFilter, setAccountFilter] = useState("all");
  const [inspectItem, setInspectItem] = useState<ListingRecord | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  // Add listing modal state
  const [productTitle, setProductTitle] = useState("");
  const [sku, setSku] = useState("");
  const [flipkartListingId, setFlipkartListingId] = useState("");
  const [templateCode, setTemplateCode] = useState("");
  const [sellerAccountId, setSellerAccountId] = useState(
    accounts.find((a) => a.is_default)?.id ?? ""
  );
  const [mrp, setMrp] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [stockQty, setStockQty] = useState("");
  const [status, setStatus] = useState<ListingStatus>("listed");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return listings.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (accountFilter !== "all" && (item.seller_account_id ?? "") !== accountFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.product_title.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.flipkart_listing_id.toLowerCase().includes(q) ||
        item.template_code.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [listings, query, statusFilter, accountFilter]);

  async function handleStatusChange(id: string, nextStatus: ListingStatus) {
    const res = await fetch(`/api/listings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    const json = await res.json();
    if (res.ok && json.listing) {
      setListings((prev) =>
        prev.map((item) => (item.id === id ? json.listing : item))
      );
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this listing record?")) return;
    const res = await fetch(`/api/listings/${id}`, { method: "DELETE" });
    if (res.ok) {
      setListings((prev) => prev.filter((item) => item.id !== id));
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_title: productTitle.trim(),
          sku: sku.trim(),
          flipkart_listing_id: flipkartListingId.trim(),
          template_code: templateCode.trim(),
          seller_account_id: sellerAccountId || null,
          mrp: mrp || null,
          selling_price: sellingPrice || null,
          stock_qty: stockQty || null,
          status,
          notes: notes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to log listing.");
        return;
      }
      setListings((prev) => [json.listing, ...prev]);
      setShowAdd(false);
      setProductTitle("");
      setSku("");
      setFlipkartListingId("");
      setTemplateCode("");
      setMrp("");
      setSellingPrice("");
      setStockQty("");
      setNotes("");
    } catch {
      setError("Network error while logging listing.");
    } finally {
      setSaving(false);
    }
  }

  function handleExportCsv() {
    const headers = [
      "Product Title",
      "SKU",
      "Flipkart Listing ID / FSN",
      "Template ID",
      "Seller Account",
      "MRP",
      "Selling Price",
      "Stock",
      "Status",
      "Listed At",
    ];
    const rows = filtered.map((item) => [
      item.product_title,
      item.sku,
      item.flipkart_listing_id,
      item.template_code,
      item.seller_accounts?.account_name ?? "",
      item.mrp ?? "",
      item.selling_price ?? "",
      item.stock_qty ?? "",
      item.status,
      item.listed_at,
    ]);
    const csv = [headers, ...rows]
      .map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
      )
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `flipkart-listings-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            All Listed & Saved Items
          </h1>
          <p className="mt-1 text-sm text-[#5B6270]">
            Track every product listed via your templates, check FSN/SKU IDs, and manage statuses per seller store.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E5E2DC] bg-white px-4 py-2.5 text-xs font-semibold text-[#14171F] hover:bg-[#FAF9F6]"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#1E40AF]"
          >
            <Plus className="h-4 w-4" />
            Log Listing
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E5E2DC] bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5B6270]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by product title, SKU, FSN / Listing ID, or Template ID..."
            className="w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] py-2 pr-3 pl-9 text-sm outline-none focus:border-[#1D4ED8] focus:bg-white"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 text-sm outline-none focus:border-[#1D4ED8]"
        >
          <option value="all">All Statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s.replace("_", " ").toUpperCase()}
            </option>
          ))}
        </select>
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

      {/* Listings Table */}
      <div className="overflow-hidden rounded-2xl border border-[#E5E2DC] bg-white">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-[#5B6270]">
            No listings found matching your filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E2DC] bg-[#FAF9F6] text-[11px] uppercase tracking-wider text-[#5B6270]">
                  <th className="px-4 py-3">Product & SKU</th>
                  <th className="px-4 py-3">Template ID</th>
                  <th className="px-4 py-3">Seller Store</th>
                  <th className="px-4 py-3">Price / Stock</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Listed Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2DC]">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAF9F6]/60">
                    <td className="px-4 py-3.5">
                      <div className="max-w-xs truncate text-sm font-semibold text-[#14171F]">
                        {item.product_title}
                      </div>
                      <div className="mt-0.5 flex flex-wrap gap-2 font-mono text-[11px] text-[#5B6270]">
                        {item.sku && <span>SKU: {item.sku}</span>}
                        {item.flipkart_listing_id && (
                          <span>FSN: {item.flipkart_listing_id}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      {item.template_code ? (
                        <div className="flex flex-col items-start gap-1">
                          <CopyIdBadge code={item.template_code} />
                          {item.template_id && (
                            <Link
                              href={`/templates/${item.template_id}`}
                              className="text-[11px] text-[#1D4ED8] hover:underline"
                            >
                              View template
                            </Link>
                          )}
                        </div>
                      ) : (
                        <span className="text-[#5B6270]">Manual</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-[#14171F]">
                      {item.seller_accounts?.account_name || "—"}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold">
                        {item.selling_price != null ? `₹${item.selling_price}` : "—"}
                        {item.mrp != null && (
                          <span className="ml-1.5 font-normal text-[#5B6270] line-through">
                            ₹{item.mrp}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#5B6270]">
                        Stock: {item.stock_qty ?? "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <select
                        value={item.status}
                        onChange={(e) =>
                          handleStatusChange(item.id, e.target.value as ListingStatus)
                        }
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold capitalize outline-none ${
                          STATUS_BADGE[item.status] || STATUS_BADGE.draft
                        }`}
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt.replace("_", " ")}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3.5 text-[#5B6270]">
                      {new Date(item.listed_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setInspectItem(item)}
                          title="Inspect applied fields"
                          className="rounded-lg p-1.5 text-[#5B6270] hover:bg-[#F6F5F1] hover:text-[#14171F]"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          title="Delete listing"
                          className="rounded-lg p-1.5 text-[#5B6270] hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Listing Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E5E2DC] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-3">
              <h2 className="font-display text-lg font-bold">Log New Listing</h2>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-lg p-1 text-[#5B6270] hover:bg-[#F6F5F1]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleCreate} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#5B6270]">
                  Product Title *
                </label>
                <input
                  type="text"
                  required
                  value={productTitle}
                  onChange={(e) => setProductTitle(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Seller SKU
                  </label>
                  <input
                    type="text"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Flipkart FSN / Listing ID
                  </label>
                  <input
                    type="text"
                    value={flipkartListingId}
                    onChange={(e) => setFlipkartListingId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Template ID (optional)
                  </label>
                  <input
                    list="template-codes"
                    value={templateCode}
                    onChange={(e) => setTemplateCode(e.target.value.toUpperCase())}
                    placeholder="TPL-XXXXXX"
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 font-mono text-sm uppercase"
                  />
                  <datalist id="template-codes">
                    {templates.map((t) => (
                      <option key={t.id} value={t.template_code}>
                        {t.name}
                      </option>
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Seller Account
                  </label>
                  <select
                    value={sellerAccountId}
                    onChange={(e) => setSellerAccountId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                  >
                    <option value="">Unassigned</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.account_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">MRP</label>
                  <input
                    type="number"
                    value={mrp}
                    onChange={(e) => setMrp(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Selling Price
                  </label>
                  <input
                    type="number"
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Stock
                  </label>
                  <input
                    type="number"
                    value={stockQty}
                    onChange={(e) => setStockQty(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5B6270]">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ListingStatus)}
                  className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s.replace("_", " ").toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5B6270]">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E5E2DC] pt-3">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="rounded-xl border border-[#E5E2DC] px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#1D4ED8] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Listing"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inspect Applied Fields Modal */}
      {inspectItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E5E2DC] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-3">
              <div>
                <h2 className="font-display text-lg font-bold">
                  {inspectItem.product_title}
                </h2>
                <p className="text-xs text-[#5B6270]">
                  Snapshot of applied form fields ({inspectItem.applied_fields?.length ?? 0})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectItem(null)}
                className="rounded-lg p-1 text-[#5B6270] hover:bg-[#F6F5F1]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!inspectItem.applied_fields || inspectItem.applied_fields.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#5B6270]">
                No field snapshot stored for this listing.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-[#E5E2DC] text-xs">
                {inspectItem.applied_fields.map((f, idx) => (
                  <div key={idx} className="flex justify-between gap-4 py-2">
                    <span className="font-semibold text-[#5B6270]">{f.label}</span>
                    <span className="text-right font-mono text-[#14171F]">
                      {String(f.value ?? "")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
