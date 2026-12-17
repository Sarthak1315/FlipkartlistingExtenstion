"use client";

import {
  Check,
  Chrome,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import type {
  FlipkartAuthFlow,
  FlipkartEnvironment,
  SellerAccount,
} from "@/lib/types";

interface AccountsClientProps {
  userEmail: string;
  initialAccounts: SellerAccount[];
}

export function AccountsClient({
  userEmail,
  initialAccounts,
}: AccountsClientProps) {
  const [accounts, setAccounts] = useState<SellerAccount[]>(initialAccounts);
  const [appUrl, setAppUrl] = useState("https://autoflip.everonlab.in");
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [banner, setBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(
    null
  );
  const [busyAccountId, setBusyAccountId] = useState<string | null>(null);

  // Add / Edit Modal
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [accountName, setAccountName] = useState("");
  const [sellerId, setSellerId] = useState("");
  const [storeEmail, setStoreEmail] = useState("");
  const [marketplace, setMarketplace] = useState("flipkart_in");
  const [environment, setEnvironment] = useState<FlipkartEnvironment>("production");
  const [authFlow, setAuthFlow] = useState<FlipkartAuthFlow>("client_credentials");
  const [appId, setAppId] = useState("");
  const [appSecret, setAppSecret] = useState("");
  const [hasSavedSecret, setHasSavedSecret] = useState(false);
  const [isDefault, setIsDefault] = useState(initialAccounts.length === 0);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setAppUrl(window.location.origin);
      const params = new URLSearchParams(window.location.search);
      if (params.get("fk_connected") === "1") {
        setBanner({
          kind: "ok",
          text: "Flipkart OAuth authorization completed and Access Token saved!",
        });
      } else if (params.get("fk_error")) {
        setBanner({
          kind: "err",
          text: params.get("fk_error") || "Flipkart OAuth failed.",
        });
      }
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

  function openCreateModal() {
    setEditingId(null);
    setAccountName("");
    setSellerId("");
    setStoreEmail("");
    setMarketplace("flipkart_in");
    setEnvironment("production");
    setAuthFlow("client_credentials");
    setAppId("");
    setAppSecret("");
    setHasSavedSecret(false);
    setIsDefault(accounts.length === 0);
    setNotes("");
    setError(null);
    setShowModal(true);
  }

  function openEditModal(acc: SellerAccount) {
    setEditingId(acc.id);
    setAccountName(acc.account_name);
    setSellerId(acc.seller_id);
    setStoreEmail(acc.store_email);
    setMarketplace(acc.marketplace || "flipkart_in");
    setEnvironment(acc.environment || "production");
    setAuthFlow(acc.auth_flow || "client_credentials");
    setAppId(acc.app_id || "");
    setAppSecret("");
    setHasSavedSecret(acc.has_app_secret);
    setIsDefault(acc.is_default);
    setNotes(acc.notes || "");
    setError(null);
    setShowModal(true);
  }

  async function handleSaveModal(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        account_name: accountName.trim(),
        seller_id: sellerId.trim(),
        store_email: storeEmail.trim(),
        marketplace,
        environment,
        auth_flow: authFlow,
        app_id: appId.trim(),
        is_default: isDefault,
        notes: notes.trim(),
      };
      if (appSecret.trim()) {
        payload.app_secret = appSecret.trim();
      }

      const res = await fetch(
        editingId ? `/api/accounts/${editingId}` : "/api/accounts",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to save seller account.");
        return;
      }

      if (editingId) {
        setAccounts((prev) =>
          prev.map((a) => {
            if (a.id === editingId) return json.account;
            return isDefault ? { ...a, is_default: false } : a;
          })
        );
        setBanner({
          kind: "ok",
          text: `Updated API settings for "${json.account.account_name}".`,
        });
      } else {
        setAccounts((prev) => {
          const updated = isDefault
            ? prev.map((a) => ({ ...a, is_default: false }))
            : prev;
          return [...updated, json.account];
        });
        setBanner({
          kind: "ok",
          text: `Added Flipkart Seller account "${json.account.account_name}".`,
        });
      }
      setShowModal(false);
    } catch {
      setError("Network error while saving account.");
    } finally {
      setSaving(false);
    }
  }

  async function handleTokenAction(
    acc: SellerAccount,
    action: "generate" | "refresh" | "expiry"
  ) {
    setBanner(null);
    setBusyAccountId(acc.id);
    try {
      const res = await fetch(`/api/flipkart/accounts/${acc.id}/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBanner({ kind: "err", text: json.error || "Flipkart API error." });
        return;
      }
      if (action === "expiry" && json.expiry) {
        const days = Math.floor(Number(json.expiry.expires_in || 0) / 86400);
        setBanner({
          kind: json.expiry.expired ? "err" : "ok",
          text: json.expiry.expired
            ? `Access token for "${acc.account_name}" is EXPIRED. Click Generate/Refresh Token.`
            : `Access token for "${acc.account_name}" is valid (${days} days remaining).`,
        });
        return;
      }
      if (json.account) {
        setAccounts((prev) =>
          prev.map((a) => (a.id === acc.id ? json.account : a))
        );
        setBanner({
          kind: "ok",
          text: `Access token generated and encrypted for "${acc.account_name}"!`,
        });
      }
    } catch {
      setBanner({ kind: "err", text: "Failed to reach server." });
    } finally {
      setBusyAccountId(null);
    }
  }

  async function handleSyncListings(acc: SellerAccount) {
    setBanner(null);
    setBusyAccountId(acc.id);
    try {
      const res = await fetch("/api/flipkart/listings/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seller_account_id: acc.id }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBanner({ kind: "err", text: json.error || "Failed to sync listings." });
        return;
      }
      if (json.account) {
        setAccounts((prev) =>
          prev.map((a) => (a.id === acc.id ? json.account : a))
        );
      }
      setBanner({
        kind: "ok",
        text: `Synced ${json.syncedCount ?? 0} listings from Flipkart API for "${acc.account_name}". View them in Listed Items.`,
      });
    } catch {
      setBanner({ kind: "err", text: "Network error during Flipkart sync." });
    } finally {
      setBusyAccountId(null);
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
    if (!confirm("Remove this Flipkart Seller account and its API credentials?")) return;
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
            Flipkart Accounts & Official API Settings
          </h1>
          <p className="mt-1 text-sm text-[#5B6270]">
            Add your Flipkart Seller accounts, configure Application ID & Application Secret from Seller Dashboard Developer Access, and manage OAuth tokens.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#1E40AF]"
        >
          <Plus className="h-4 w-4" />
          Add Flipkart Account & Secret
        </button>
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

      {/* Setup Guide & Extension Sync */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E5E2DC] bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
            <ShieldCheck className="h-4 w-4" />
            Where to get your Flipkart App ID & Secret
          </div>
          <ol className="mt-2.5 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-[#5B6270]">
            <li>
              Log into <strong className="text-[#14171F]">seller.flipkart.com</strong> →{" "}
              <strong className="text-[#14171F]">Manage Profile → Developer Access</strong>.
            </li>
            <li>
              Click <strong className="text-[#14171F]">Create New Access</strong> (Self Access Application) to get your{" "}
              <code className="font-mono text-[#14171F]">Application ID</code> and{" "}
              <code className="font-mono text-[#14171F]">Application Secret</code>.
            </li>
            <li>
              For 3rd-party apps, set Redirect URL to:{" "}
              <code className="font-mono text-[#14171F]">{appUrl}/api/flipkart/oauth/callback</code>
            </li>
          </ol>
        </div>

        <div className="rounded-2xl border border-[#E5E2DC] bg-white p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#5B6270]">
            <Chrome className="h-4 w-4" />
            Workspace & Extension URL ({userEmail})
          </div>
          <div className="mt-2.5 flex items-center gap-2">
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
            Secrets are encrypted at rest with AES-256-GCM on the server and never sent back in plain text.
          </p>
        </div>
      </div>

      {/* Seller Accounts List */}
      <div className="rounded-2xl border border-[#E5E2DC] bg-white p-5">
        <h2 className="font-display text-base font-bold">
          Configured Flipkart Seller Accounts ({accounts.length})
        </h2>

        {accounts.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#5B6270]">
            No seller accounts configured yet. Click &ldquo;Add Flipkart Account & Secret&rdquo; to connect your store via Flipkart Seller API.
          </div>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {accounts.map((acc) => {
              const isBusy = busyAccountId === acc.id;
              const tokenExpired =
                acc.token_expires_at &&
                new Date(acc.token_expires_at).getTime() <= Date.now();
              const hasCreds = Boolean(acc.app_id && acc.has_app_secret);

              return (
                <div
                  key={acc.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E5E2DC] bg-[#FAF9F6] p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#1D4ED8] shadow-2xs">
                          <Store className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-base font-bold">
                              {acc.account_name}
                            </span>
                            {acc.is_default && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-500" />
                                Default
                              </span>
                            )}
                            <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#5B6270] border border-[#E5E2DC]">
                              {acc.environment}
                            </span>
                          </div>
                          <div className="font-mono text-[11px] text-[#5B6270]">
                            {acc.seller_id
                              ? `Seller ID: ${acc.seller_id}`
                              : "No Seller ID"}
                            {acc.store_email ? ` • ${acc.store_email}` : ""}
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

                    {/* API Credentials & Token Status Box */}
                    <div className="mt-4 space-y-2 rounded-xl border border-[#E5E2DC] bg-white p-3.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#5B6270]">
                          Flipkart API Status
                        </span>
                        {acc.has_access_token && !tokenExpired ? (
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                            Token Active
                          </span>
                        ) : acc.has_access_token && tokenExpired ? (
                          <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                            Token Expired
                          </span>
                        ) : hasCreds ? (
                          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                            Credentials Saved (Need Token)
                          </span>
                        ) : (
                          <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-semibold text-stone-600">
                            Not Configured
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                        <div>
                          <div className="text-[#5B6270]">App ID</div>
                          <div className="truncate font-mono font-semibold text-[#14171F]">
                            {acc.app_id || "—"}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#5B6270]">App Secret</div>
                          <div className="font-mono font-semibold text-[#14171F]">
                            {acc.has_app_secret ? acc.app_secret_masked : "Not set"}
                          </div>
                        </div>
                      </div>

                      {acc.token_expires_at && (
                        <div className="flex items-center gap-1.5 text-[11px] text-[#5B6270]">
                          <Clock className="h-3 w-3" />
                          <span>
                            Access token expires:{" "}
                            {new Date(acc.token_expires_at).toLocaleString()}
                          </span>
                        </div>
                      )}

                      {acc.last_api_error && (
                        <div className="rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700">
                          Last API error: {acc.last_api_error}
                        </div>
                      )}
                    </div>

                    {/* Flipkart API Action Buttons */}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {acc.auth_flow === "authorization_code" ? (
                        <a
                          href={`/api/flipkart/oauth/authorize?accountId=${acc.id}`}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Authorize on Flipkart
                        </a>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy || !hasCreds}
                          onClick={() => handleTokenAction(acc, "generate")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          {isBusy ? "Working..." : "Generate Token"}
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy || !hasCreds}
                        onClick={() => handleTokenAction(acc, "expiry")}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E2DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#14171F] hover:bg-[#F6F5F1] disabled:opacity-50"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        Check Expiry
                      </button>

                      <button
                        type="button"
                        disabled={isBusy || !hasCreds}
                        onClick={() => handleSyncListings(acc)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? "animate-spin" : ""}`} />
                        Sync Listings
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#E5E2DC] pt-3 text-xs">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openEditModal(acc)}
                        className="inline-flex items-center gap-1 font-semibold text-[#14171F] hover:text-[#1D4ED8]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit Keys
                      </button>
                      {!acc.is_default && (
                        <button
                          type="button"
                          onClick={() => setAsDefault(acc.id)}
                          className="font-semibold text-[#1D4ED8] hover:underline"
                        >
                          Set Default
                        </button>
                      )}
                    </div>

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
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Seller Account + Flipkart Secret Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E5E2DC] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-3">
              <h2 className="font-display text-lg font-bold">
                {editingId
                  ? "Edit Flipkart Account & API Secret"
                  : "Add Flipkart Seller Account & Secret"}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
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

            <form onSubmit={handleSaveModal} className="mt-4 space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Store / Account Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="e.g. Shree Enterprise"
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
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Environment
                  </label>
                  <select
                    value={environment}
                    onChange={(e) =>
                      setEnvironment(
                        e.target.value === "sandbox" ? "sandbox" : "production"
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                  >
                    <option value="production">Production (api.flipkart.net)</option>
                    <option value="sandbox">Sandbox (sandbox-api.flipkart.net)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    OAuth Flow Type
                  </label>
                  <select
                    value={authFlow}
                    onChange={(e) =>
                      setAuthFlow(
                        e.target.value === "authorization_code"
                          ? "authorization_code"
                          : "client_credentials"
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                  >
                    <option value="client_credentials">
                      Self Access (Client Credentials)
                    </option>
                    <option value="authorization_code">
                      3rd Party Partner (Authorization Code)
                    </option>
                  </select>
                </div>
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 space-y-3">
                <div className="text-xs font-bold text-[#1D4ED8]">
                  Flipkart Seller API Credentials (Developer Access)
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Application ID (appId / client_id)
                  </label>
                  <input
                    type="text"
                    value={appId}
                    onChange={(e) => setAppId(e.target.value)}
                    placeholder="Paste your Flipkart Application ID"
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] bg-white px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Application Secret (appSecret / client_secret)
                  </label>
                  <input
                    type="password"
                    value={appSecret}
                    onChange={(e) => setAppSecret(e.target.value)}
                    placeholder={
                      hasSavedSecret
                        ? "Saved (leave blank to keep existing secret)"
                        : "Paste your Flipkart Application Secret"
                    }
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] bg-white px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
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
                    <option value="flipkart_in">Flipkart India</option>
                    <option value="shopsy_in">Shopsy by Flipkart</option>
                  </select>
                </div>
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
                Set as default seller account
              </label>

              <div className="flex justify-end gap-2 border-t border-[#E5E2DC] pt-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-[#E5E2DC] px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#1D4ED8] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  {saving ? "Saving..." : editingId ? "Save Changes" : "Save Account & Secret"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
