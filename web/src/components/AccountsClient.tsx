"use client";

import {
  Check,
  Chrome,
  Copy,
  Plus,
  Star,
  Store,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { SellerAccount } from "@/lib/types";

interface AccountsClientProps {
  userEmail: string;
  initialAccounts: SellerAccount[];
}

export function AccountsClient({
  userEmail,
  initialAccounts,
}: AccountsClientProps) {
  const [accounts, setAccounts] = useState<SellerAccount[]>(initialAccounts);
  const [appUrl, setAppUrl] = useState("http://localhost:3000");
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [accountName, setAccountName] = useState("");
  const [sellerId, setSellerId] = useState("");
  const [storeEmail, setStoreEmail] = useState("");
  const [marketplace, setMarketplace] = useState("flipkart_in");
  const [isDefault, setIsDefault] = useState(initialAccounts.length === 0);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setAppUrl(window.location.origin);
    }
  }, []);

  async function copyAppUrl() {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1500);
    } catch {
      // ignore
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          account_name: accountName.trim(),
          seller_id: sellerId.trim(),
          store_email: storeEmail.trim(),
          marketplace,
          is_default: isDefault,
          notes: notes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to add seller account.");
        return;
      }
      setAccounts((prev) => {
        const updated = isDefault
          ? prev.map((a) => ({ ...a, is_default: false }))
          : prev;
        return [...updated, json.account];
      });
      setShowAdd(false);
      setAccountName("");
      setSellerId("");
      setStoreEmail("");
      setNotes("");
    } catch {
      setError("Network error while creating account.");
    } finally {
      setSaving(false);
    }
  }

  async function setAsDefault(id: string) {
    const res = await fetch(`/api/accounts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_default: true }),
    });
    if (res.ok) {
      setAccounts((prev) =>
        prev.map((a) => ({ ...a, is_default: a.id === id }))
      );
    }
  }

  async function toggleStatus(acc: SellerAccount) {
    const nextStatus = acc.status === "active" ? "paused" : "active";
    const res = await fetch(`/api/accounts/${acc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    const json = await res.json();
    if (res.ok && json.account) {
      setAccounts((prev) =>
        prev.map((a) => (a.id === acc.id ? json.account : a))
      );
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Remove this Flipkart Seller account from your workspace?")) return;
    const res = await fetch(`/api/accounts/${id}`, { method: "DELETE" });
    if (res.ok) {
      setAccounts((prev) => prev.filter((a) => a.id !== id));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            Account Management
          </h1>
          <p className="mt-1 text-sm text-[#5B6270]">
            Manage your online account, connect the Chrome extension, and organize multiple Flipkart Seller stores.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#1E40AF]"
        >
          <Plus className="h-4 w-4" />
          Add Flipkart Seller Account
        </button>
      </div>

      {/* Online Account & Extension Sync Info */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E5E2DC] bg-white p-5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#5B6270]">
            Workspace Account
          </div>
          <div className="mt-2 font-display text-lg font-bold text-[#14171F]">
            {userEmail}
          </div>
          <p className="mt-1 text-xs text-[#5B6270]">
            Sign in with this same email and password inside the FlipList Chrome Extension to sync templates and listings in real time.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E5E2DC] bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
            <Chrome className="h-4 w-4" />
            Chrome Extension Server URL
          </div>
          <div className="mt-2 flex items-center gap-2">
            <code className="flex-1 truncate rounded-xl border border-[#E5E2DC] bg-[#F6F5F1] px-3 py-2 font-mono text-xs">
              {appUrl}
            </code>
            <button
              type="button"
              onClick={copyAppUrl}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E2DC] bg-white px-3 py-2 text-xs font-semibold hover:bg-[#FAF9F6]"
            >
              {copiedUrl ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" /> Copy
                </>
              )}
            </button>
          </div>
          <p className="mt-2 text-xs text-[#5B6270]">
            Paste this URL into the Chrome Extension&apos;s Server URL field so it connects to your online deployment.
          </p>
        </div>
      </div>

      {/* Seller Accounts List */}
      <div className="rounded-2xl border border-[#E5E2DC] bg-white p-5">
        <h2 className="font-display text-base font-bold">
          Connected Flipkart Seller Stores ({accounts.length})
        </h2>

        {accounts.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#5B6270]">
            No seller stores added yet. Click &ldquo;Add Flipkart Seller Account&rdquo; to tag templates and listings by store.
          </div>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="flex flex-col justify-between rounded-2xl border border-[#E5E2DC] bg-[#FAF9F6] p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#1D4ED8] shadow-2xs">
                        <Store className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-display text-base font-bold">
                            {acc.account_name}
                          </span>
                          {acc.is_default && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-500" />
                              Default
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-[#5B6270]">
                          {acc.seller_id ? `Seller ID: ${acc.seller_id}` : "No Seller ID set"}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleStatus(acc)}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                        acc.status === "active"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-stone-300 bg-stone-200 text-stone-700"
                      }`}
                    >
                      {acc.status}
                    </button>
                  </div>

                  {acc.store_email && (
                    <div className="mt-3 text-xs text-[#5B6270]">
                      Store Email: <span className="text-[#14171F]">{acc.store_email}</span>
                    </div>
                  )}
                  {acc.notes && (
                    <div className="mt-1 text-xs text-[#5B6270]">{acc.notes}</div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#E5E2DC] pt-3 text-xs">
                  {!acc.is_default ? (
                    <button
                      type="button"
                      onClick={() => setAsDefault(acc.id)}
                      className="font-semibold text-[#1D4ED8] hover:underline"
                    >
                      Set as Default
                    </button>
                  ) : (
                    <span className="text-[#5B6270]">Primary extension store</span>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDelete(acc.id)}
                    className="inline-flex items-center gap-1 text-red-600 hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Account Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E5E2DC] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-3">
              <h2 className="font-display text-lg font-bold">
                Add Flipkart Seller Account
              </h2>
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
                  Store / Account Name *
                </label>
                <input
                  type="text"
                  required
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="e.g. Bharat Electronics Hub"
                  className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5B6270]">
                  Flipkart Seller ID / GSTIN
                </label>
                <input
                  type="text"
                  value={sellerId}
                  onChange={(e) => setSellerId(e.target.value)}
                  placeholder="e.g. FKSLR88219"
                  className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5B6270]">
                  Seller Hub Email
                </label>
                <input
                  type="email"
                  value={storeEmail}
                  onChange={(e) => setStoreEmail(e.target.value)}
                  placeholder="store@company.com"
                  className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5B6270]">
                  Marketplace
                </label>
                <select
                  value={marketplace}
                  onChange={(e) => setMarketplace(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                >
                  <option value="flipkart_in">Flipkart India (seller.flipkart.com)</option>
                  <option value="shopsy_in">Shopsy by Flipkart</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5B6270]">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="h-4 w-4 accent-[#1D4ED8]"
                />
                Set as default seller account in Chrome extension
              </label>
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
                  {saving ? "Saving..." : "Add Store"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
