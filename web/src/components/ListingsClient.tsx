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
import { CopyIdBadge } from "./CopyIdBadge";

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

const STATUS_BADGE: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  listed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  inactive: "bg-stone-200 text-stone-700 border-stone-300",
  draft: "bg-stone-100 text-stone-700 border-stone-200",
  qc_pending: "bg-amber-50 text-amber-700 border-amber-200",
  failed: "bg-red-50 text-red-700 border-red-200",
  archived: "bg-slate-100 text-slate-600 border-slate-200",
};

const TAX_CODE_OPTIONS = ["", "GST_0", "GST_3", "GST_5", "GST_12", "GST_18", "GST_28"];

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
  const [showPublish, setShowPublish] = useState(false);

  // Publish to Flipkart API modal state
  const [pubAccountId, setPubAccountId] = useState(
    accounts.find((a) => a.is_default)?.id ?? accounts[0]?.id ?? ""
  );
  const [pubTemplateId, setPubTemplateId] = useState("");
  const [pubListingDbId, setPubListingDbId] = useState<string | null>(null);
  const [pubMode, setPubMode] = useState<"create" | "update" | "price" | "inventory">(
    "create"
  );
  const [pubSku, setPubSku] = useState("");
  const [pubProductId, setPubProductId] = useState("");
  const [pubTitle, setPubTitle] = useState("");
  const [pubCategory, setPubCategory] = useState("");
  const [pubMrp, setPubMrp] = useState("");
  const [pubSellingPrice, setPubSellingPrice] = useState("");
  const [pubInventory, setPubInventory] = useState("10");
  const [pubLocationId, setPubLocationId] = useState("WH");
  const [pubHsn, setPubHsn] = useState("");
  const [pubTaxCode, setPubTaxCode] = useState("GST_18");
  const [pubListingStatus, setPubListingStatus] = useState<"ACTIVE" | "INACTIVE">(
    "ACTIVE"
  );
  const [pubFulfillmentProfile, setPubFulfillmentProfile] = useState<
    "NON_FBF" | "FBF"
  >("NON_FBF");
  const [pubDispatchSla, setPubDispatchSla] = useState("2");
  const [pubShippingProvider, setPubShippingProvider] = useState<
    "FLIPKART" | "SELLER"
  >("FLIPKART");
  const [pubProcurementType, setPubProcurementType] = useState<
    "REGULAR" | "EXPRESS" | "DOMESTIC"
  >("REGULAR");
  const [pubLength, setPubLength] = useState("");
  const [pubBreadth, setPubBreadth] = useState("");
  const [pubHeight, setPubHeight] = useState("");
  const [pubWeight, setPubWeight] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [pubError, setPubError] = useState<string | null>(null);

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
  const [status, setStatus] = useState<ListingStatus>("listed");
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

  function openPublishEmpty() {
    setPubAccountId(selectedAccountId || accounts[0]?.id || "");
    setPubTemplateId("");
    setPubListingDbId(null);
    setPubMode("create");
    setPubSku("");
    setPubProductId("");
    setPubTitle("");
    setPubCategory("");
    setPubMrp("");
    setPubSellingPrice("");
    setPubInventory("10");
    setPubLocationId("WH");
    setPubHsn("");
    setPubTaxCode("GST_18");
    setPubListingStatus("ACTIVE");
    setPubFulfillmentProfile("NON_FBF");
    setPubDispatchSla("2");
    setPubShippingProvider("FLIPKART");
    setPubProcurementType("REGULAR");
    setPubLength("");
    setPubBreadth("");
    setPubHeight("");
    setPubWeight("");
    setPubError(null);
    setShowPublish(true);
  }

  function openPublishFromListing(item: ListingRecord) {
    setPubAccountId(selectedAccountId || item.seller_account_id || accounts[0]?.id || "");
    setPubTemplateId(item.template_id || "");
    setPubListingDbId(item.seller_account_id === selectedAccountId ? item.id : null);
    setPubMode(item.seller_account_id === selectedAccountId ? "update" : "create");
    setPubSku(item.sku || "");
    setPubProductId(item.flipkart_listing_id || "");
    setPubTitle(item.product_title || "");
    setPubCategory(item.category || "");
    setPubMrp(item.mrp != null ? String(item.mrp) : "");
    setPubSellingPrice(item.selling_price != null ? String(item.selling_price) : "");
    setPubInventory(item.stock_qty != null ? String(item.stock_qty) : "10");
    setPubLocationId(item.location_id || "WH");
    setPubHsn(item.hsn || "");
    setPubTaxCode(item.tax_code || "GST_18");
    setPubListingStatus(item.status === "inactive" ? "INACTIVE" : "ACTIVE");
    setPubFulfillmentProfile(
      item.fulfillment_profile === "FBF" ? "FBF" : "NON_FBF"
    );
    setPubDispatchSla(item.dispatch_sla != null ? String(item.dispatch_sla) : "2");
    setPubShippingProvider(
      item.shipping_provider === "SELLER" ? "SELLER" : "FLIPKART"
    );
    setPubProcurementType(
      item.procurement_type === "EXPRESS" || item.procurement_type === "DOMESTIC"
        ? item.procurement_type
        : "REGULAR"
    );
    const pkg = item.package_details as {
      dimensions?: { length?: number; breadth?: number; height?: number };
      weight?: number;
    };
    setPubLength(pkg?.dimensions?.length ? String(pkg.dimensions.length) : "");
    setPubBreadth(pkg?.dimensions?.breadth ? String(pkg.dimensions.breadth) : "");
    setPubHeight(pkg?.dimensions?.height ? String(pkg.dimensions.height) : "");
    setPubWeight(pkg?.weight ? String(pkg.weight) : "");
    setPubError(null);
    setShowPublish(true);
  }

  function applyTemplateToPublish(tplId: string) {
    setPubTemplateId(tplId);
    const tpl = templates.find((t) => t.id === tplId);
    if (!tpl) return;
    if (tpl.summary?.product_title) setPubTitle(tpl.summary.product_title);
    if (tpl.summary?.sku) setPubSku(tpl.summary.sku);
    if (tpl.summary?.flipkart_listing_id) {
      setPubProductId(tpl.summary.flipkart_listing_id);
    }
    if (tpl.category) setPubCategory(tpl.category);
    if (tpl.summary?.mrp != null) setPubMrp(String(tpl.summary.mrp));
    if (tpl.summary?.selling_price != null) {
      setPubSellingPrice(String(tpl.summary.selling_price));
    }
    if (tpl.summary?.stock_qty != null) setPubInventory(String(tpl.summary.stock_qty));
    if (tpl.summary?.hsn) setPubHsn(tpl.summary.hsn);
    if (tpl.summary?.gst_percent) {
      const pct = tpl.summary.gst_percent.replace(/[^0-9]/g, "");
      if (pct) setPubTaxCode(`GST_${pct}`);
    }
  }

  async function handleSyncFromFlipkart() {
    if (!selectedAccountId) {
      setBanner({
        kind: "err",
        text: "Select a Seller Account first, or add one in Accounts & API Settings.",
      });
      return;
    }
    setBanner(null);
    setSyncing(true);
    try {
      const res = await fetch("/api/flipkart/listings/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seller_account_id: selectedAccountId,
          skus: syncSkus.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBanner({ kind: "err", text: json.error || "Sync failed." });
        return;
      }
      if (Array.isArray(json.listings)) {
        setListings(json.listings);
      }
      const extra =
        json.unavailable?.length > 0
          ? ` (Unavailable SKUs: ${json.unavailable.join(", ")})`
          : "";
      setBanner({
        kind: "ok",
        text: `Synced ${json.syncedCount ?? 0} listings from Flipkart Seller API${extra}.`,
      });
    } catch {
      setBanner({ kind: "err", text: "Network error while syncing from Flipkart." });
    } finally {
      setSyncing(false);
    }
  }

  async function handlePublishSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPubError(null);
    setPublishing(true);
    try {
      const res = await fetch("/api/flipkart/listings/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seller_account_id: pubAccountId,
          template_id: pubTemplateId || null,
          listing_db_id: pubListingDbId,
          mode: pubMode,
          sku: pubSku.trim(),
          product_id: pubProductId.trim(),
          product_title: pubTitle.trim(),
          category: pubCategory.trim(),
          mrp: pubMrp,
          selling_price: pubSellingPrice,
          inventory: pubInventory,
          location_id: pubLocationId.trim() || "WH",
          hsn: pubHsn.trim(),
          tax_code: pubTaxCode,
          listing_status: pubListingStatus,
          fulfillment_profile: pubFulfillmentProfile,
          dispatch_sla: pubDispatchSla,
          shipping_provider: pubShippingProvider,
          procurement_type: pubProcurementType,
          length: pubLength || undefined,
          breadth: pubBreadth || undefined,
          height: pubHeight || undefined,
          weight: pubWeight || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPubError(json.error || "Flipkart Listing API rejected the request.");
        return;
      }
      if (json.listing) {
        setListings((prev) => {
          const exists = prev.some((l) => l.id === json.listing.id);
          return exists
            ? prev.map((l) => (l.id === json.listing.id ? json.listing : l))
            : [json.listing, ...prev];
        });
      }
      setShowPublish(false);
      setBanner({
        kind: "ok",
        text: `Published SKU "${pubSku}" via Flipkart Seller API (${pubMode.toUpperCase()})!`,
      });
    } catch {
      setPubError("Network error calling Flipkart Listing API.");
    } finally {
      setPublishing(false);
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
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this listing record from your web app?")) return;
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
            Sync full listing details from Flipkart Seller API v3, view all attributes in your web app, and publish or push any listing to your selected Flipkart account.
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
            onClick={openPublishEmpty}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#1E40AF]"
          >
            <CloudUpload className="h-4 w-4" />
            Create / Publish via Flipkart API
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
            No listings found. Click &ldquo;Sync from Flipkart API&rdquo; above to pull your live listings or &ldquo;Create / Publish via Flipkart API&rdquo;.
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

                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openPublishFromListing(item)}
                          title="Use / Publish listing to selected Flipkart account"
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-[#1D4ED8] hover:bg-blue-100"
                        >
                          <Send className="h-3 w-3" />
                          Use / Push
                        </button>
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

      {/* Publish / Update via Official Flipkart Seller API v3 Modal */}
      {showPublish && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E5E2DC] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-3">
              <div>
                <h2 className="font-display text-lg font-bold">
                  Publish / Update Listing via Official Flipkart API v3
                </h2>
                <p className="text-xs text-[#5B6270]">
                  Sends directly to <code className="font-mono">/sellers/listings/v3</code> on your selected Flipkart Seller Account.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPublish(false)}
                className="rounded-lg p-1 text-[#5B6270] hover:bg-[#F6F5F1]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {pubError && (
              <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {pubError}
              </div>
            )}

            <form onSubmit={handlePublishSubmit} className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Target Flipkart Seller Account *
                  </label>
                  <select
                    required
                    value={pubAccountId}
                    onChange={(e) => setPubAccountId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 text-sm"
                  >
                    <option value="">Select Account...</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.account_name} ({a.environment})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Flipkart API Endpoint Mode
                  </label>
                  <select
                    value={pubMode}
                    onChange={(e) =>
                      setPubMode(
                        e.target.value as "create" | "update" | "price" | "inventory"
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 text-sm"
                  >
                    <option value="create">Create Listing (POST /listings/v3)</option>
                    <option value="update">Update Full Listing (/update)</option>
                    <option value="price">Update Price Only (/update/price)</option>
                    <option value="inventory">
                      Update Inventory Only (/update/inventory)
                    </option>
                  </select>
                </div>
              </div>

              {templates.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Prefill from Saved Template (optional)
                  </label>
                  <select
                    value={pubTemplateId}
                    onChange={(e) => applyTemplateToPublish(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 text-sm"
                  >
                    <option value="">-- Choose a saved template --</option>
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.template_code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Seller SKU ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={pubSku}
                    onChange={(e) => setPubSku(e.target.value)}
                    placeholder="SKU-001"
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Product ID / FSN *
                  </label>
                  <input
                    type="text"
                    required={pubMode === "create" || pubMode === "update"}
                    value={pubProductId}
                    onChange={(e) => setPubProductId(e.target.value)}
                    placeholder="FSN..."
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Listing Status
                  </label>
                  <select
                    value={pubListingStatus}
                    onChange={(e) =>
                      setPubListingStatus(
                        e.target.value === "INACTIVE" ? "INACTIVE" : "ACTIVE"
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Product Title (for local display)
                  </label>
                  <input
                    type="text"
                    value={pubTitle}
                    onChange={(e) => setPubTitle(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Category / Vertical
                  </label>
                  <input
                    type="text"
                    value={pubCategory}
                    onChange={(e) => setPubCategory(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    MRP (INR) *
                  </label>
                  <input
                    type="number"
                    required={pubMode !== "inventory"}
                    value={pubMrp}
                    onChange={(e) => setPubMrp(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Selling Price *
                  </label>
                  <input
                    type="number"
                    required={pubMode !== "inventory"}
                    value={pubSellingPrice}
                    onChange={(e) => setPubSellingPrice(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Inventory / Stock *
                  </label>
                  <input
                    type="number"
                    required={pubMode !== "price"}
                    value={pubInventory}
                    onChange={(e) => setPubInventory(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Location ID
                  </label>
                  <input
                    type="text"
                    value={pubLocationId}
                    onChange={(e) => setPubLocationId(e.target.value)}
                    placeholder="WH"
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-5">
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    HSN
                  </label>
                  <input
                    type="text"
                    value={pubHsn}
                    onChange={(e) => setPubHsn(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Tax Code
                  </label>
                  <select
                    value={pubTaxCode}
                    onChange={(e) => setPubTaxCode(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-2.5 py-2 text-sm"
                  >
                    {TAX_CODE_OPTIONS.map((tc) => (
                      <option key={tc} value={tc}>
                        {tc || "None"}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Fulfillment
                  </label>
                  <select
                    value={pubFulfillmentProfile}
                    onChange={(e) =>
                      setPubFulfillmentProfile(
                        e.target.value === "FBF" ? "FBF" : "NON_FBF"
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-2.5 py-2 text-sm"
                  >
                    <option value="NON_FBF">NON_FBF</option>
                    <option value="FBF">FBF</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    SLA (Days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={pubDispatchSla}
                    onChange={(e) => setPubDispatchSla(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Shipping
                  </label>
                  <select
                    value={pubShippingProvider}
                    onChange={(e) =>
                      setPubShippingProvider(
                        e.target.value === "SELLER" ? "SELLER" : "FLIPKART"
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-2.5 py-2 text-sm"
                  >
                    <option value="FLIPKART">FLIPKART</option>
                    <option value="SELLER">SELLER</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-5">
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Procurement
                  </label>
                  <select
                    value={pubProcurementType}
                    onChange={(e) =>
                      setPubProcurementType(
                        e.target.value as "REGULAR" | "EXPRESS" | "DOMESTIC"
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-2.5 py-2 text-sm"
                  >
                    <option value="REGULAR">REGULAR</option>
                    <option value="EXPRESS">EXPRESS</option>
                    <option value="DOMESTIC">DOMESTIC</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Length (cm)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={pubLength}
                    onChange={(e) => setPubLength(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Breadth (cm)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={pubBreadth}
                    onChange={(e) => setPubBreadth(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Height (cm)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={pubHeight}
                    onChange={(e) => setPubHeight(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Weight (kg)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={pubWeight}
                    onChange={(e) => setPubWeight(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E5E2DC] pt-3">
                <button
                  type="button"
                  onClick={() => setShowPublish(false)}
                  className="rounded-xl border border-[#E5E2DC] px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={publishing}
                  className="rounded-xl bg-[#1D4ED8] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  {publishing ? "Sending to Flipkart API..." : "Publish to Flipkart Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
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
                <span className="text-[#5B6270]">Stock ({inspectItem.location_id || "WH"}):</span>{" "}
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
                  Flipkart Official API Raw Payload / Response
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
