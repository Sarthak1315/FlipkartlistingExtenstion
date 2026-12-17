"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FileText,
  Layers,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  ShieldCheck,
  Store,
  X,
} from "lucide-react";
import { useState } from "react";

interface AppShellProps {
  userEmail: string;
  userRole?: "user" | "super_admin";
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/templates", label: "Saved Templates", icon: FileText },
  { href: "/listings", label: "Listed Items", icon: ListChecks },
  { href: "/accounts", label: "Accounts & API Settings", icon: Store },
];

export function AppShell({
  userEmail,
  userRole = "user",
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const navItems =
    userRole === "super_admin"
      ? [
          ...NAV_ITEMS,
          { href: "/admin", label: "Super Admin", icon: ShieldCheck },
        ]
      : NAV_ITEMS;

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F5F1] text-[#14171F] lg:flex">
      {/* Mobile Header */}
      <div className="flex items-center justify-between border-b border-[#E5E2DC] bg-white px-4 py-3 lg:hidden">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1D4ED8] text-white">
            <Layers className="h-4 w-4" />
          </div>
          <span className="font-display text-base font-bold tracking-tight">
            FlipList Studio
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="rounded-lg border border-[#E5E2DC] p-2 text-[#14171F]"
          aria-label="Toggle navigation"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Sidebar */}
      <aside
        className={`${
          mobileOpen ? "block" : "hidden"
        } w-full shrink-0 border-b border-[#E5E2DC] bg-white lg:block lg:w-64 lg:border-b-0 lg:border-r`}
      >
        <div className="flex h-full flex-col justify-between p-5">
          <div>
            <Link href="/dashboard" className="hidden items-center gap-3 lg:flex">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1D4ED8] text-white shadow-xs">
                <Layers className="h-4 w-4" />
              </div>
              <div>
                <div className="font-display text-base font-bold tracking-tight text-[#14171F]">
                  FlipList Studio
                </div>
                <div className="text-[11px] font-medium text-[#5B6270]">
                  Seller Hub Sync
                </div>
              </div>
            </Link>

            <nav className="mt-2 space-y-1 lg:mt-8">
              {navItems.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== "/dashboard" && pathname.startsWith(item.href));
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                      active
                        ? "bg-[#1D4ED8] text-white shadow-xs"
                        : "text-[#5B6270] hover:bg-[#F6F5F1] hover:text-[#14171F]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="mt-8 border-t border-[#E5E2DC] pt-4">
            <div className="mb-3 rounded-xl bg-[#F6F5F1] px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5B6270]">
                  Signed in
                </span>
                {userRole === "super_admin" && (
                  <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                    SUPER ADMIN
                  </span>
                )}
              </div>
              <div className="mt-0.5 truncate text-xs font-medium text-[#14171F]">
                {userEmail}
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E5E2DC] bg-white px-3 py-2 text-xs font-semibold text-[#14171F] transition hover:bg-[#F6F5F1] disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              {signingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
