"use client";

import Link from "next/link";
import {
  CloudUpload,
  Download,
  Eye,
  Plus,
  RefreshCw,
  Search,
  Send,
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
import { splitSkus } from "@/lib/flipkart-helpers";
import { sendToFlipkart, syncFlipkartAccount } from "@/lib/sync-client";
import { CopyIdBadge } from "./CopyIdBadge";
import { PublishListingModal } from "./PublishListingModal";
import { QuickEditModal } from "./QuickEditModal";

interface ListingsClientProps {
  initialListings: ListingRecord[];
  accounts: SellerAccount[];
  templates: ListingTemplate[];
}

const STATUS_OPTIONS: ListingStatus[] = [
  "active",
  "inactive",
  "listed",
  "qc_pending",
  "draft",
  "failed",
  "archived",
];

/** Statuses you can set by hand. Active and inactive always come from Flipkart. */
const LOCAL_STATUSES: ListingStatus[] = ["qc_pending", "listed", "draft", "failed", "archived"];

const STATUS_BADGE: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  listed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  inactive: "bg-stone-200 text-stone-700 border-stone-300",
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
  const [selectedAccountId, setSelectedAccountId] = useState(
    accounts.find((a) => a.is_default)?.id ?? accounts[0]?.id ?? ""
  );
  const [syncSkus, setSyncSkus] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [banner, setBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(
    null
  );

  // Modals
  const [inspectItem, setInspectItem] = useState<ListingRecord | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [publishing, setPublishing] = useState<{
    mode: "create" | "update";
    accountId: string;
    source: ListingRecord | null;
  } | null>(null);
  const [quickEdit, setQuickEdit] = useState<{
    kind: "price" | "inventory";
    item: ListingRecord;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Manual Log Listing modal state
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
  const [status, setStatus] = useState<ListingStatus>("qc_pending");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) ?? null;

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
        item.listing_id.toLowerCase().includes(q) ||
        item.template_code.toLowerCase().includes(q) ||
        item.hsn.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [listings, query, statusFilter, accountFilter]);

  /** Adds or replaces rows by ID, keeping the rest of the list as it is. */
  function mergeListings(next: ListingRecord[]) {
    setListings((prev) => {
      const incoming = new Map(next.map((l) => [l.id, l]));
      const kept = prev.map((l) => incoming.get(l.id) ?? l);
      const known = new Set(prev.map((l) => l.id));
      return [...next.filter((l) => !known.has(l.id)), ...kept];
    });
  }

  function handleSaved(listing: ListingRecord, message: string) {
    mergeListings([listing]);
    setPublishing(null);
    setQuickEdit(null);
    setBanner({ kind: "ok", text: message });
  }

  async function handleSyncFromFlipkart() {
    setBanner(null);
    setSyncing(true);
    try {
      const result = await syncFlipkartAccount(selectedAccountId, {
        skus: splitSkus(syncSkus),
        onProgress: (text) => setBanner({ kind: "ok", text }),
        onBatch: mergeListings,
      });
      const missing = result.notFound.length
        ? ` Not found on Flipkart: ${result.notFound.join(", ")}.`
        : "";
      setBanner({
        kind: "ok",
        text: `Synced ${result.listings.length} listings from Flipkart.${missing}`,
      });
    } catch (err) {
      setBanner({ kind: "err", text: err instanceof Error ? err.message : "Sync failed." });
    } finally {
      setSyncing(false);
    }
  }

  async function handleCheckApproval(item: ListingRecord) {
    const accountId = item.seller_account_id || selectedAccountId;
    if (!accountId || !item.sku) {
      setBanner({ kind: "err", text: "This item needs a SKU and a seller account to be checked." });
      return;
    }
    setBusyId(item.id);
    setBanner(null);
    try {
      const result = await syncFlipkartAccount(accountId, { skus: [item.sku] });
      mergeListings(result.listings);
      setBanner(
        result.listings.length
          ? { kind: "ok", text: `"${item.sku}" is on Flipkart and has been updated.` }
          : {
              kind: "err",
              text: `Flipkart does not list "${item.sku}" yet. It may still be in quality check, or the SKU may differ from the one in Seller Hub.`,
            }
      );
    } catch (err) {
      setBanner({ kind: "err", text: err instanceof Error ? err.message : "Check failed." });
    } finally {
      setBusyId(null);
    }
  }

  async function handleLiveStatus(item: ListingRecord, next: "ACTIVE" | "INACTIVE") {
    setBusyId(item.id);
    setBanner(null);
    try {
      const { listing } = await sendToFlipkart({
        seller_account_id: item.seller_account_id ?? "",
        mode: "status",
        sku: item.sku,
        edits: { listing_status: next },
      });
      handleSaved(listing, `"${item.sku}" is now ${next.toLowerCase()} on Flipkart.`);
    } catch (err) {
      setBanner({ kind: "err", text: err instanceof Error ? err.message : "Update failed." });
    } finally {
      setBusyId(null);
    }
  }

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
    } else {
      setBanner({ kind: "err", text: json.error || "Failed to update status." });
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Remove this from the web app? The listing on Flipkart is not affected.")) return;
    const res = await fetch(`/api/listings/${id}`, { method: "DELETE" });
    if (res.ok) {
      setListings((prev) => prev.filter((item) => item.id !== id));
    }
  }

  async function handleCreateManual(e: React.FormEvent) {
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
      "FSN / Product ID",
      "Flipkart Listing ID",
      "Seller Account",
      "MRP",
      "Selling Price",
      "Stock",
      "Location ID",
      "HSN",
      "Tax Code",
      "Fulfillment",
      "Dispatch SLA",
      "Status",
      "Listed At",
    ];
    const rows = filtered.map((item) => [
      item.product_title,
      item.sku,
      item.flipkart_listing_id,
      item.listing_id,
      item.seller_accounts?.account_name ?? "",
      item.mrp ?? "",
      item.selling_price ?? "",
      item.stock_qty ?? "",
      item.location_id,
      item.hsn,
      item.tax_code,
      item.fulfillment_profile,
      item.dispatch_sla ?? "",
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
            Listings & Official Flipkart API Manager
          </h1>
          <p className="mt-1 text-sm text-[#5B6270]">
            Sync listings from Flipkart, change price, stock and status, and publish approved products to another account.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E5E2DC] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#14171F] hover:bg-[#FAF9F6]"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E5E2DC] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#14171F] hover:bg-[#FAF9F6]"
          >
            <Plus className="h-4 w-4" />
            Log Local Entry
          </button>
          <button
            type="button"
            onClick={() =>
              setPublishing({ mode: "create", accountId: selectedAccountId, source: null })
            }
            className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#1E40AF]"
          >
            <CloudUpload className="h-4 w-4" />
            Publish with FSN
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            banner.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Selected Account & Live Sync Bar */}
      <div className="rounded-2xl border border-[#E5E2DC] bg-white p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="min-w-0 flex-1">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5B6270]">
              Selected Flipkart Seller Account (for Sync & Publish)
            </label>
            <select
              value={selectedAccountId}
              onChange={(e) => setSelectedAccountId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 text-sm font-medium outline-none focus:border-[#1D4ED8]"
            >
              {accounts.length === 0 ? (
                <option value="">No seller accounts configured yet</option>
              ) : (
                accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.account_name}
                    {acc.seller_id ? ` (${acc.seller_id})` : ""} —{" "}
                    {acc.app_id && acc.has_app_secret
                      ? acc.has_access_token
                        ? "API Connected"
                        : "Secret Saved"
                      : "No API Keys"}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="min-w-0 flex-1">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#5B6270]">
              Specific SKUs to Fetch (optional, comma-separated; leave blank for all)
            </label>
            <input
              type="text"
              value={syncSkus}
              onChange={(e) => setSyncSkus(e.target.value)}
              placeholder="e.g. SKU-101, SKU-102"
              className="mt-1 w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 font-mono text-sm outline-none focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={syncing || !selectedAccountId}
              onClick={handleSyncFromFlipkart}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Syncing..." : "Sync from Flipkart API"}
            </button>
            {selectedAccount && (!selectedAccount.app_id || !selectedAccount.has_app_secret) && (
              <Link
                href="/accounts"
                className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                Add API Secret →
              </Link>
            )}
          </div>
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
            placeholder="Search by Title, SKU, FSN / Product ID, HSN, Listing ID, or Template ID..."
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
            No listings found. Click &ldquo;Sync from Flipkart API&rdquo; above to load your live listings.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E2DC] bg-[#FAF9F6] text-[11px] uppercase tracking-wider text-[#5B6270]">
                  <th className="px-4 py-3">Product / SKU / FSN</th>
                  <th className="px-4 py-3">Seller Account</th>
                  <th className="px-4 py-3">Price & Inventory</th>
                  <th className="px-4 py-3">Tax & Fulfillment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2DC]">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAF9F6]/60">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="max-w-xs truncate text-sm font-semibold text-[#14171F]">
                          {item.product_title}
                        </span>
                        {item.synced_from_api && (
                          <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#1D4ED8]">
                            API
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-2 font-mono text-[11px] text-[#5B6270]">
                        {item.sku && <span>SKU: {item.sku}</span>}
                        {item.flipkart_listing_id && (
                          <span>FSN: {item.flipkart_listing_id}</span>
                        )}
                        {item.listing_id && <span>LID: {item.listing_id}</span>}
                      </div>
                      {item.template_code && (
                        <div className="mt-1">
                          <CopyIdBadge code={item.template_code} />
                        </div>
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
                      <div className="mt-0.5 text-[11px] text-[#5B6270]">
                        Stock: {item.stock_qty ?? "—"}{" "}
                        {item.location_id ? `(${item.location_id})` : ""}
                      </div>
                      {item.synced_from_api && (
                        <div className="mt-1 flex gap-2 text-[11px] font-semibold text-[#1D4ED8]">
                          <button
                            type="button"
                            onClick={() => setQuickEdit({ kind: "price", item })}
                            className="hover:underline"
                          >
                            Edit price
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuickEdit({ kind: "inventory", item })}
                            className="hover:underline"
                          >
                            Edit stock
                          </button>
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-[11px] text-[#5B6270]">
                      <div>
                        {item.hsn ? `HSN: ${item.hsn}` : "No HSN"}
                        {item.tax_code ? ` • ${item.tax_code}` : ""}
                      </div>
                      <div className="mt-0.5">
                        {item.fulfillment_profile || "NON_FBF"} •{" "}
                        {item.shipping_provider || "FLIPKART"}
                        {item.dispatch_sla != null ? ` • SLA ${item.dispatch_sla}d` : ""}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <select
                        aria-label={`Status of ${item.sku || item.product_title}`}
                        value={item.status}
                        disabled={
                          busyId === item.id ||
                          (item.synced_from_api && item.status === "archived")
                        }
                        onChange={(e) =>
                          item.synced_from_api
                            ? handleLiveStatus(
                                item,
                                e.target.value === "active" ? "ACTIVE" : "INACTIVE"
                              )
                            : handleStatusChange(item.id, e.target.value as ListingStatus)
                        }
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold capitalize outline-none disabled:opacity-60 ${
                          STATUS_BADGE[item.status] || STATUS_BADGE.draft
                        }`}
                      >
                        {[
                          ...new Set<ListingStatus>([
                            item.status,
                            ...(item.synced_from_api
                              ? (["active", "inactive"] as const)
                              : LOCAL_STATUSES),
                          ]),
                        ].map((opt) => (
                          <option key={opt} value={opt}>
                            {opt.replace("_", " ")}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {!item.flipkart_listing_id ? (
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleCheckApproval(item)}
                            title="Waiting for Flipkart approval. Click to check now."
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60"
                          >
                            <RefreshCw
                              className={`h-3 w-3 ${busyId === item.id ? "animate-spin" : ""}`}
                            />
                            Waiting for Flipkart - check
                          </button>
                        ) : (
                          <>
                            {item.synced_from_api && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPublishing({
                                    mode: "update",
                                    accountId: item.seller_account_id ?? "",
                                    source: item,
                                  })
                                }
                                className="rounded-lg border border-[#E5E2DC] bg-white px-2 py-1 text-[11px] font-semibold hover:bg-[#F6F5F1]"
                              >
                                Edit
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setPublishing({
                                  mode: "create",
                                  accountId:
                                    accounts.find(
                                      (a) =>
                                        a.id !== item.seller_account_id && a.status === "active"
                                    )?.id ?? "",
                                  source: item,
                                })
                              }
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-[#1D4ED8] hover:bg-blue-100"
                            >
                              <Send className="h-3 w-3" />
                              Publish to another account
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setInspectItem(item)}
                          title="Inspect all details"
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

      {publishing && (
        <PublishListingModal
          mode={publishing.mode}
          accounts={accounts}
          templates={templates}
          initialAccountId={publishing.accountId}
          source={publishing.source}
          onClose={() => setPublishing(null)}
          onSaved={handleSaved}
        />
      )}
      {quickEdit && (
        <QuickEditModal
          kind={quickEdit.kind}
          item={quickEdit.item}
          onClose={() => setQuickEdit(null)}
          onSaved={handleSaved}
        />
      )}

      {/* Manual Log Listing Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E5E2DC] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-3">
              <h2 className="font-display text-lg font-bold">Log Local Listing Entry</h2>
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

            <form onSubmit={handleCreateManual} className="mt-4 space-y-3.5">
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
                    Flipkart FSN / Product ID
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
                  {LOCAL_STATUSES.map((s) => (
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

      {/* Inspect Full Details Modal */}
      {inspectItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E5E2DC] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-3">
              <div>
                <h2 className="font-display text-lg font-bold">
                  {inspectItem.product_title}
                </h2>
                <p className="font-mono text-xs text-[#5B6270]">
                  SKU: {inspectItem.sku || "—"} • FSN:{" "}
                  {inspectItem.flipkart_listing_id || "—"}
                  {inspectItem.listing_id ? ` • LID: ${inspectItem.listing_id}` : ""}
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

            <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-[#F6F5F1] p-3.5 text-xs sm:grid-cols-3">
              <div>
                <span className="text-[#5B6270]">MRP / Price:</span>{" "}
                <strong>
                  ₹{inspectItem.mrp ?? "—"} / ₹{inspectItem.selling_price ?? "—"}
                </strong>
              </div>
              <div>
                <span className="text-[#5B6270]">Stock{inspectItem.location_id ? ` (${inspectItem.location_id})` : ""}:</span>{" "}
                <strong>{inspectItem.stock_qty ?? "—"}</strong>
              </div>
              <div>
                <span className="text-[#5B6270]">HSN / Tax:</span>{" "}
                <strong>
                  {inspectItem.hsn || "—"} / {inspectItem.tax_code || "—"}
                </strong>
              </div>
              <div>
                <span className="text-[#5B6270]">Fulfillment:</span>{" "}
                <strong>{inspectItem.fulfillment_profile}</strong>
              </div>
              <div>
                <span className="text-[#5B6270]">Shipping:</span>{" "}
                <strong>{inspectItem.shipping_provider}</strong>
              </div>
              <div>
                <span className="text-[#5B6270]">SLA / Procurement:</span>{" "}
                <strong>
                  {inspectItem.dispatch_sla ?? "—"}d / {inspectItem.procurement_type}
                </strong>
              </div>
            </div>

            {inspectItem.api_raw && Object.keys(inspectItem.api_raw).length > 0 && (
              <div className="mt-4">
                <div className="text-xs font-bold uppercase tracking-wider text-[#5B6270]">
                  Full details from Flipkart
                </div>
                <pre className="mt-1.5 max-h-60 overflow-auto rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] p-3 font-mono text-[11px]">
                  {JSON.stringify(inspectItem.api_raw, null, 2)}
                </pre>
              </div>
            )}

            {inspectItem.applied_fields && inspectItem.applied_fields.length > 0 && (
              <div className="mt-4">
                <div className="text-xs font-bold uppercase tracking-wider text-[#5B6270]">
                  Applied Template Fields ({inspectItem.applied_fields.length})
                </div>
                <div className="mt-1.5 divide-y divide-[#E5E2DC] text-xs">
                  {inspectItem.applied_fields.map((f, idx) => (
                    <div key={idx} className="flex justify-between gap-4 py-2">
                      <span className="font-semibold text-[#5B6270]">{f.label}</span>
                      <span className="text-right font-mono text-[#14171F]">
                        {String(f.value ?? "")}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
