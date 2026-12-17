"use client";

import Link from "next/link";
import {
  FileText,
  KeyRound,
  ListChecks,
  Plus,
  Search,
  ShieldCheck,
  Store,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { ListingRecord, ListingStatus, ListingTemplate, SellerAccount } from "@/lib/types";
import { CopyIdBadge } from "./CopyIdBadge";

export interface AdminUserRow {
  id: string;
  email: string;
  username: string | null;
  full_name: string;
  role: string;
  is_active: boolean;
  created_at: string;
  counts: {
    accounts: number;
    templates: number;
    listings: number;
  };
}

export type AdminAccountRow = SellerAccount & {
  owner_email: string;
  owner_username: string | null;
};

export type AdminTemplateRow = ListingTemplate & {
  owner_email: string;
  owner_username: string | null;
};

export type AdminListingRow = ListingRecord & {
  owner_email: string;
  owner_username: string | null;
};

interface AdminClientProps {
  currentUserId: string;
  initialUsers: AdminUserRow[];
  initialAccounts: AdminAccountRow[];
  initialTemplates: AdminTemplateRow[];
  initialListings: AdminListingRow[];
}

type AdminTab = "users" | "accounts" | "templates" | "listings";

const STATUS_OPTIONS: ListingStatus[] = [
  "listed",
  "qc_pending",
  "draft",
  "failed",
  "archived",
];

export function AdminClient({
  currentUserId,
  initialUsers,
  initialAccounts,
  initialTemplates,
  initialListings,
}: AdminClientProps) {
  const [users, setUsers] = useState<AdminUserRow[]>(initialUsers);
  const [accounts] = useState<AdminAccountRow[]>(initialAccounts);
  const [templates, setTemplates] = useState<AdminTemplateRow[]>(initialTemplates);
  const [listings, setListings] = useState<AdminListingRow[]>(initialListings);
  const [activeTab, setActiveTab] = useState<AdminTab>("users");
  const [query, setQuery] = useState("");
  const [banner, setBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Create User Modal
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newFullName, setNewFullName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"user" | "super_admin">("user");
  const [newStoreName, setNewStoreName] = useState("");
  const [savingUser, setSavingUser] = useState(false);

  // Password Reset Modal
  const [resetTarget, setResetTarget] = useState<AdminUserRow | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetting, setResetting] = useState(false);

  const q = query.trim().toLowerCase();

  const filteredUsers = useMemo(() => {
    if (!q) return users;
    return users.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        (u.username ?? "").toLowerCase().includes(q) ||
        u.full_name.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    );
  }, [users, q]);

  const filteredAccounts = useMemo(() => {
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.account_name.toLowerCase().includes(q) ||
        a.seller_id.toLowerCase().includes(q) ||
        a.owner_email.toLowerCase().includes(q) ||
        (a.owner_username ?? "").toLowerCase().includes(q)
    );
  }, [accounts, q]);

  const filteredTemplates = useMemo(() => {
    if (!q) return templates;
    return templates.filter(
      (t) =>
        t.template_code.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        t.owner_email.toLowerCase().includes(q) ||
        (t.owner_username ?? "").toLowerCase().includes(q)
    );
  }, [templates, q]);

  const filteredListings = useMemo(() => {
    if (!q) return listings;
    return listings.filter(
      (l) =>
        l.product_title.toLowerCase().includes(q) ||
        l.sku.toLowerCase().includes(q) ||
        l.template_code.toLowerCase().includes(q) ||
        l.owner_email.toLowerCase().includes(q)
    );
  }, [listings, q]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    setSavingUser(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: newEmail.trim(),
          username: newUsername.trim() || undefined,
          full_name: newFullName.trim(),
          password: newPassword,
          role: newRole,
          store_name: newStoreName.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBanner({ kind: "err", text: json.error || "Failed to create user." });
        return;
      }
      setUsers((prev) => [json.user, ...prev]);
      setShowCreateUser(false);
      setNewEmail("");
      setNewUsername("");
      setNewFullName("");
      setNewPassword("");
      setNewRole("user");
      setNewStoreName("");
      setBanner({ kind: "ok", text: `Created user ${json.user.email}.` });
    } finally {
      setSavingUser(false);
    }
  }

  async function toggleUserActive(u: AdminUserRow) {
    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !u.is_active }),
    });
    const json = await res.json();
    if (!res.ok) {
      setBanner({ kind: "err", text: json.error || "Failed to update status." });
      return;
    }
    setUsers((prev) => prev.map((row) => (row.id === u.id ? json.user : row)));
    setBanner({
      kind: "ok",
      text: `${u.email} is now ${json.user.is_active ? "active" : "suspended"}.`,
    });
  }

  async function changeUserRole(u: AdminUserRow, nextRole: string) {
    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: nextRole }),
    });
    const json = await res.json();
    if (!res.ok) {
      setBanner({ kind: "err", text: json.error || "Failed to change role." });
      return;
    }
    setUsers((prev) => prev.map((row) => (row.id === u.id ? json.user : row)));
    setBanner({ kind: "ok", text: `Updated role for ${u.email} to ${nextRole}.` });
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    setResetting(true);
    try {
      const res = await fetch(`/api/admin/users/${resetTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: resetPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        setBanner({ kind: "err", text: json.error || "Failed to reset password." });
        return;
      }
      setBanner({
        kind: "ok",
        text: `Password updated for ${resetTarget.username || resetTarget.email}.`,
      });
      setResetTarget(null);
      setResetPassword("");
    } finally {
      setResetting(false);
    }
  }

  async function handleDeleteUser(u: AdminUserRow) {
    if (!confirm(`Delete user ${u.email} and all their templates & listings?`)) return;
    const res = await fetch(`/api/admin/users/${u.id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) {
      setBanner({ kind: "err", text: json.error || "Failed to delete user." });
      return;
    }
    setUsers((prev) => prev.filter((row) => row.id !== u.id));
    setBanner({ kind: "ok", text: `Deleted user ${u.email}.` });
  }

  async function handleDeleteTemplate(id: string) {
    if (!confirm("Delete this template from the system?")) return;
    const res = await fetch(`/api/admin/templates/${id}`, { method: "DELETE" });
    if (res.ok) {
      setTemplates((prev) => prev.filter((t) => t.id !== id));
    }
  }

  async function handleListingStatus(id: string, status: ListingStatus) {
    const res = await fetch(`/api/admin/listings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setListings((prev) =>
        prev.map((l) => (l.id === id ? { ...l, status } : l))
      );
    }
  }

  async function handleDeleteListing(id: string) {
    if (!confirm("Delete this listing record?")) return;
    const res = await fetch(`/api/admin/listings/${id}`, { method: "DELETE" });
    if (res.ok) {
      setListings((prev) => prev.filter((l) => l.id !== id));
    }
  }

  const totalReuses = templates.reduce((sum, t) => sum + (t.usage_count || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-[11px] font-bold text-amber-900">
            <ShieldCheck className="h-3.5 w-3.5" />
            SUPER ADMIN CONSOLE
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Platform Control Center
          </h1>
          <p className="mt-1 text-sm text-[#5B6270]">
            Manage all registered users, Flipkart Seller stores, saved templates, and listed items across the entire application.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateUser(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#1E40AF]"
        >
          <Plus className="h-4 w-4" />
          Create User / Admin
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

      {/* Global KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E5E2DC] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[#5B6270]">
            <span>Total Users</span>
            <Users className="h-4 w-4 text-[#1D4ED8]" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold">{users.length}</div>
          <div className="mt-1 text-xs text-[#5B6270]">
            {users.filter((u) => u.is_active).length} active accounts
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5E2DC] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[#5B6270]">
            <span>Seller Stores</span>
            <Store className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold">{accounts.length}</div>
          <div className="mt-1 text-xs text-[#5B6270]">Across all users</div>
        </div>

        <div className="rounded-2xl border border-[#E5E2DC] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[#5B6270]">
            <span>All Templates</span>
            <FileText className="h-4 w-4 text-[#1D4ED8]" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold">{templates.length}</div>
          <div className="mt-1 text-xs text-[#5B6270]">{totalReuses} total reuses</div>
        </div>

        <div className="rounded-2xl border border-[#E5E2DC] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[#5B6270]">
            <span>All Listed Items</span>
            <ListChecks className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-display text-3xl font-bold">{listings.length}</div>
          <div className="mt-1 text-xs text-[#5B6270]">
            {listings.filter((l) => l.status === "active" || l.status === "listed").length} live
          </div>
        </div>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E5E2DC] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "users", label: `Users (${users.length})` },
              { id: "accounts", label: `Seller Stores (${accounts.length})` },
              { id: "templates", label: `Templates (${templates.length})` },
              { id: "listings", label: `Listings (${listings.length})` },
            ] as Array<{ id: AdminTab; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === tab.id
                  ? "bg-[#14171F] text-white"
                  : "bg-[#F6F5F1] text-[#5B6270] hover:text-[#14171F]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5B6270]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search across table..."
            className="w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] py-2 pr-3 pl-9 text-xs outline-none focus:border-[#1D4ED8] focus:bg-white"
          />
        </div>
      </div>

      {/* USERS TAB */}
      {activeTab === "users" && (
        <div className="overflow-hidden rounded-2xl border border-[#E5E2DC] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E2DC] bg-[#FAF9F6] text-[11px] uppercase tracking-wider text-[#5B6270]">
                  <th className="px-4 py-3">User / ID</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Usage</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2DC]">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === currentUserId;
                  return (
                    <tr key={u.id} className="hover:bg-[#FAF9F6]/60">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#14171F]">
                          {u.email}
                          {isSelf && (
                            <span className="ml-1.5 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#1D4ED8]">
                              You
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-[#5B6270]">
                          {u.username ? `ID: ${u.username}` : "No User ID"}
                          {u.full_name ? ` • ${u.full_name}` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          disabled={isSelf}
                          value={u.role}
                          onChange={(e) => changeUserRole(u, e.target.value)}
                          className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] px-2 py-1 text-xs font-semibold disabled:opacity-60"
                        >
                          <option value="user">User</option>
                          <option value="super_admin">Super Admin</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => toggleUserActive(u)}
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold disabled:opacity-60 ${
                            u.is_active
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-red-200 bg-red-50 text-red-700"
                          }`}
                        >
                          {u.is_active ? "Active" : "Suspended"}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-[#5B6270]">
                        {u.counts.accounts} stores • {u.counts.templates} templates •{" "}
                        {u.counts.listings} listings
                      </td>
                      <td className="px-4 py-3 text-[#5B6270]">
                        {new Date(u.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setResetTarget(u)}
                            title="Reset password"
                            className="rounded-lg p-1.5 text-[#5B6270] hover:bg-[#F6F5F1] hover:text-[#14171F]"
                          >
                            <KeyRound className="h-4 w-4" />
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u)}
                              title="Delete user"
                              className="rounded-lg p-1.5 text-[#5B6270] hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SELLER STORES TAB */}
      {activeTab === "accounts" && (
        <div className="overflow-hidden rounded-2xl border border-[#E5E2DC] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E2DC] bg-[#FAF9F6] text-[11px] uppercase tracking-wider text-[#5B6270]">
                  <th className="px-4 py-3">Store Name</th>
                  <th className="px-4 py-3">Seller ID</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Marketplace</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2DC]">
                {filteredAccounts.map((acc) => (
                  <tr key={acc.id}>
                    <td className="px-4 py-3 font-semibold">{acc.account_name}</td>
                    <td className="px-4 py-3 font-mono text-[#5B6270]">
                      {acc.seller_id || "—"}
                    </td>
                    <td className="px-4 py-3">
                      {acc.owner_username ? `${acc.owner_username} (` : ""}
                      {acc.owner_email}
                      {acc.owner_username ? ")" : ""}
                    </td>
                    <td className="px-4 py-3">{acc.marketplace}</td>
                    <td className="px-4 py-3 capitalize">{acc.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TEMPLATES TAB */}
      {activeTab === "templates" && (
        <div className="overflow-hidden rounded-2xl border border-[#E5E2DC] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E2DC] bg-[#FAF9F6] text-[11px] uppercase tracking-wider text-[#5B6270]">
                  <th className="px-4 py-3">Template ID</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Fields / Uses</th>
                  <th className="px-4 py-3 text-right">Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2DC]">
                {filteredTemplates.map((tpl) => (
                  <tr key={tpl.id}>
                    <td className="px-4 py-3">
                      <CopyIdBadge code={tpl.template_code} />
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      <Link
                        href={`/templates/${tpl.id}`}
                        className="hover:text-[#1D4ED8] hover:underline"
                      >
                        {tpl.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-[#5B6270]">{tpl.owner_email}</td>
                    <td className="px-4 py-3 text-[#5B6270]">
                      {Array.isArray(tpl.fields) ? tpl.fields.length : 0} fields •{" "}
                      {tpl.usage_count ?? 0} uses
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(tpl.id)}
                        className="rounded-lg p-1.5 text-[#5B6270] hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LISTINGS TAB */}
      {activeTab === "listings" && (
        <div className="overflow-hidden rounded-2xl border border-[#E5E2DC] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E2DC] bg-[#FAF9F6] text-[11px] uppercase tracking-wider text-[#5B6270]">
                  <th className="px-4 py-3">Product & SKU</th>
                  <th className="px-4 py-3">Template ID</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2DC]">
                {filteredListings.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{item.product_title}</div>
                      <div className="font-mono text-[11px] text-[#5B6270]">
                        {item.sku ? `SKU: ${item.sku}` : ""}
                        {item.flipkart_listing_id
                          ? ` • FSN: ${item.flipkart_listing_id}`
                          : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {item.template_code ? (
                        <CopyIdBadge code={item.template_code} />
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#5B6270]">{item.owner_email}</td>
                    <td className="px-4 py-3">
                      <select
                        value={item.status}
                        disabled={item.synced_from_api}
                        title={item.synced_from_api ? "Managed on Flipkart by its owner" : undefined}
                        onChange={(e) =>
                          handleListingStatus(item.id, e.target.value as ListingStatus)
                        }
                        className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] px-2 py-1 text-xs capitalize"
                      >
                        {[...new Set([item.status, ...STATUS_OPTIONS])].map((opt) => (
                          <option key={opt} value={opt}>
                            {opt.replace("_", " ")}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteListing(item.id)}
                        className="rounded-lg p-1.5 text-[#5B6270] hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create User Modal */}
      {showCreateUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E5E2DC] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-3">
              <h2 className="font-display text-lg font-bold">
                Create User / Super Admin
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateUser(false)}
                className="rounded-lg p-1 text-[#5B6270] hover:bg-[#F6F5F1]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateUser} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#5B6270]">
                  Email *
                </label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    User ID (optional)
                  </label>
                  <input
                    type="text"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="e.g. SELLER01"
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5B6270]">
                    Role
                  </label>
                  <select
                    value={newRole}
                    onChange={(e) =>
                      setNewRole(e.target.value === "super_admin" ? "super_admin" : "user")
                    }
                    className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                  >
                    <option value="user">Standard User</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5B6270]">
                  Full Name
                </label>
                <input
                  type="text"
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5B6270]">
                  Default Store Name (optional)
                </label>
                <input
                  type="text"
                  value={newStoreName}
                  onChange={(e) => setNewStoreName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5B6270]">
                  Password * (min 6 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-[#E5E2DC] pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreateUser(false)}
                  className="rounded-xl border border-[#E5E2DC] px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="rounded-xl bg-[#1D4ED8] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  {savingUser ? "Creating..." : "Create User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#E5E2DC] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-3">
              <h2 className="font-display text-base font-bold">Reset Password</h2>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="rounded-lg p-1 text-[#5B6270] hover:bg-[#F6F5F1]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-xs text-[#5B6270]">
              Set a new password for{" "}
              <strong className="text-[#14171F]">
                {resetTarget.username || resetTarget.email}
              </strong>
              .
            </p>
            <form onSubmit={handleResetPassword} className="mt-4 space-y-3">
              <input
                type="password"
                required
                minLength={6}
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                placeholder="New password (min 6 chars)"
                className="w-full rounded-xl border border-[#E5E2DC] px-3 py-2 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="rounded-xl border border-[#E5E2DC] px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetting}
                  className="rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white"
                >
                  {resetting ? "Updating..." : "Update Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
