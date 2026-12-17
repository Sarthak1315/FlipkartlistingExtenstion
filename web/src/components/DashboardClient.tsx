"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  FileText,
  ListChecks,
  Repeat,
  Search,
  Store,
} from "lucide-react";
import { useState } from "react";
import type { ListingRecord, ListingTemplate, SellerAccount } from "@/lib/types";
import { CopyIdBadge } from "./CopyIdBadge";

interface DashboardClientProps {
  templates: ListingTemplate[];
  listings: ListingRecord[];
  accounts: SellerAccount[];
}

const STATUS_BADGE: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  inactive: "bg-stone-200 text-stone-700 border-stone-300",
  listed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  draft: "bg-stone-100 text-stone-700 border-stone-200",
  qc_pending: "bg-amber-50 text-amber-700 border-amber-200",
  failed: "bg-red-50 text-red-700 border-red-200",
  archived: "bg-slate-100 text-slate-600 border-slate-200",
};

export function DashboardClient({
  templates,
  listings,
  accounts,
}: DashboardClientProps) {
  const router = useRouter();
  const [lookupId, setLookupId] = useState("");
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);

  const totalReuses = templates.reduce((acc, t) => acc + (t.usage_count || 0), 0);
  const activeAccounts = accounts.filter((a) => a.status === "active").length;

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    const id = lookupId.trim();
    if (!id) return;
    setLookupError(null);
    setLookingUp(true);
    try {
      const res = await fetch(`/api/templates/lookup?id=${encodeURIComponent(id)}`);
      const json = await res.json();
      if (!res.ok || !json.template) {
        setLookupError(json.error || `No template found for ID "${id}".`);
        return;
      }
      router.push(`/templates/${json.template.id}`);
    } catch {
      setLookupError("Failed to look up template.");
    } finally {
      setLookingUp(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#14171F] sm:text-3xl">
            Seller Hub Command Center
          </h1>
          <p className="mt-1 text-sm text-[#5B6270]">
            Manage your saved listing templates, track listed products, and sync with the Chrome extension.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/templates"
            className="rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1E40AF]"
          >
            + New Template
          </Link>
          <Link
            href="/accounts"
            className="rounded-xl border border-[#E5E2DC] bg-white px-4 py-2 text-xs font-semibold text-[#14171F] transition hover:bg-[#FAF9F6]"
          >
            Manage Seller Accounts
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E5E2DC] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#5B6270]">
            <span>Saved Templates</span>
            <FileText className="h-4 w-4 text-[#1D4ED8]" />
          </div>
          <div className="mt-3 font-display text-3xl font-bold">{templates.length}</div>
          <div className="mt-1 text-xs text-[#5B6270]">Ready for ID-based autofill</div>
        </div>

        <div className="rounded-2xl border border-[#E5E2DC] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#5B6270]">
            <span>Listed & Saved Items</span>
            <ListChecks className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-3 font-display text-3xl font-bold">{listings.length}</div>
          <div className="mt-1 text-xs text-[#5B6270]">
            {listings.filter((l) => l.status === "active" || l.status === "listed").length} live
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5E2DC] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#5B6270]">
            <span>Seller Accounts</span>
            <Store className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-3 font-display text-3xl font-bold">{accounts.length}</div>
          <div className="mt-1 text-xs text-[#5B6270]">{activeAccounts} active stores</div>
        </div>

        <div className="rounded-2xl border border-[#E5E2DC] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#5B6270]">
            <span>Template Reuses</span>
            <Repeat className="h-4 w-4 text-[#1D4ED8]" />
          </div>
          <div className="mt-3 font-display text-3xl font-bold">{totalReuses}</div>
          <div className="mt-1 text-xs text-[#5B6270]">Second-time autofills logged</div>
        </div>
      </div>

      {/* Quick ID Lookup */}
      <div className="rounded-2xl border border-[#E5E2DC] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-base font-bold">
              Quick Template Lookup by ID
            </h2>
            <p className="mt-0.5 text-xs text-[#5B6270]">
              Enter a Template ID (e.g. <span className="font-mono font-semibold">TPL-XXXXXX</span>) or UUID to inspect or edit its captured form fields.
            </p>
          </div>
          <form onSubmit={handleLookup} className="flex w-full max-w-md gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5B6270]" />
              <input
                type="text"
                value={lookupId}
                onChange={(e) => setLookupId(e.target.value)}
                placeholder="Enter Template ID (e.g. TPL-7K9M2X)"
                className="w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] py-2 pr-3 pl-9 font-mono text-xs outline-none focus:border-[#1D4ED8] focus:bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={lookingUp}
              className="rounded-xl bg-[#14171F] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#2A3040] disabled:opacity-50"
            >
              {lookingUp ? "Searching..." : "Open"}
            </button>
          </form>
        </div>
        {lookupError && (
          <p className="mt-3 text-xs font-medium text-red-600">{lookupError}</p>
        )}
      </div>

      {/* Two-Column Tables */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Templates */}
        <section className="rounded-2xl border border-[#E5E2DC] bg-white p-5">
          <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-3.5">
            <h2 className="font-display text-base font-bold">Recent Saved Templates</h2>
            <Link
              href="/templates"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {templates.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#5B6270]">
              No templates saved yet. Capture one from Flipkart Seller Hub with the Chrome extension or create one manually.
            </div>
          ) : (
            <div className="divide-y divide-[#E5E2DC]">
              {templates.slice(0, 5).map((tpl) => (
                <div
                  key={tpl.id}
                  className="flex items-center justify-between gap-3 py-3.5"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/templates/${tpl.id}`}
                      className="block truncate text-sm font-semibold text-[#14171F] hover:text-[#1D4ED8]"
                    >
                      {tpl.name}
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#5B6270]">
                      <span>{Array.isArray(tpl.fields) ? tpl.fields.length : 0} fields</span>
                      <span>•</span>
                      <span>{tpl.usage_count ?? 0} uses</span>
                      {tpl.seller_accounts?.account_name && (
                        <>
                          <span>•</span>
                          <span>{tpl.seller_accounts.account_name}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <CopyIdBadge code={tpl.template_code} />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Listings */}
        <section className="rounded-2xl border border-[#E5E2DC] bg-white p-5">
          <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-3.5">
            <h2 className="font-display text-base font-bold">Recent Listed Items</h2>
            <Link
              href="/listings"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {listings.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#5B6270]">
              No listings recorded yet. Once you reuse a template in the extension or log a listing, it appears here.
            </div>
          ) : (
            <div className="divide-y divide-[#E5E2DC]">
              {listings.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[#14171F]">
                      {item.product_title}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#5B6270]">
                      {item.sku && <span className="font-mono">SKU: {item.sku}</span>}
                      {item.template_code && (
                        <span className="font-mono text-[#1D4ED8]">
                          ({item.template_code})
                        </span>
                      )}
                      {item.selling_price != null && (
                        <span>₹{item.selling_price}</span>
                      )}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                      STATUS_BADGE[item.status] || STATUS_BADGE.draft
                    }`}
                  >
                    {item.status.replace("_", " ")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
