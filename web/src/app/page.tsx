import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  CopyCheck,
  Database,
  Layers,
  Store,
} from "lucide-react";
import { SetupBanner } from "@/components/SetupBanner";
import { isDatabaseConfigured } from "@/lib/auth";
import { getCurrentSessionUser } from "@/lib/auth-server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const configured = isDatabaseConfigured();
  const signupOpen = process.env.ALLOW_PUBLIC_SIGNUP === "true";

  if (configured) {
    const user = await getCurrentSessionUser();
    if (user) {
      redirect("/dashboard");
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F5F1] text-[#14171F]">
      <header className="border-b border-[#E5E2DC] bg-white/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1D4ED8] text-white">
              <Layers className="h-4 w-4" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight">
              FlipList Studio
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-xl px-4 py-2 text-sm font-semibold text-[#14171F] hover:bg-[#F6F5F1]"
            >
              Sign in
            </Link>
            {signupOpen && (
              <Link
                href="/signup"
                className="rounded-xl bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-[#1E40AF]"
              >
                Create Account
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
        {!configured && (
          <div className="mb-8">
            <SetupBanner />
          </div>
        )}

        <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#E5E2DC] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1D4ED8]">
              <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
              Chrome Extension + Online Seller Dashboard
            </div>
            <h1 className="mt-5 font-display text-4xl font-extrabold tracking-tight text-[#14171F] sm:text-5xl">
              Save a Flipkart listing template once. Reuse it anytime by{" "}
              <span className="text-[#1D4ED8]">Template ID</span>.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#5B6270]">
              Capture every visible input, dropdown, textarea, and category attribute on Flipkart Seller Hub into your online PostgreSQL database. Next time you list a product, enter the Template ID in the Chrome extension to autofill the entire form and log your listing across seller accounts.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              {signupOpen && (
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1E40AF]"
                >
                  Get Started Online
                  <ArrowRight className="h-4 w-4" />
                </Link>
              )}
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-[#E5E2DC] bg-white px-6 py-3 text-sm font-semibold text-[#14171F] transition hover:bg-[#FAF9F6]"
              >
                Sign in to Dashboard
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-[#E5E2DC] bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#5B6270]">
                    Sample Saved Template
                  </div>
                  <div className="mt-1 font-display text-lg font-bold">
                    Men Cotton Oversized Tee
                  </div>
                </div>
                <span className="rounded-lg bg-blue-50 px-3 py-1 font-mono text-xs font-semibold text-[#1D4ED8]">
                  TPL-7K9M2X
                </span>
              </div>
              <div className="mt-4 space-y-3 text-sm">
                <div className="flex items-center justify-between rounded-xl bg-[#F6F5F1] px-3.5 py-2.5">
                  <span className="text-[#5B6270]">Captured Form Fields</span>
                  <span className="font-semibold">34 inputs & attributes</span>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-[#F6F5F1] px-3.5 py-2.5">
                  <span className="text-[#5B6270]">Seller Store</span>
                  <span className="font-semibold">UrbanThread India</span>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-[#F6F5F1] px-3.5 py-2.5">
                  <span className="text-[#5B6270]">Listings Created</span>
                  <span className="font-semibold text-emerald-700">18 listed</span>
                </div>
              </div>
              <div className="mt-5 flex items-center gap-2 text-xs font-medium text-[#5B6270]">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Enter <span className="font-mono font-semibold text-[#14171F]">TPL-7K9M2X</span> in the Chrome extension to autofill
              </div>
            </div>
          </div>
        </div>

        <div className="mt-16 grid gap-5 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#E5E2DC] bg-white p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
              <Database className="h-5 w-5" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold">
              Full Form Capture to Cloud DB
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5B6270]">
              Scan all Flipkart Seller Hub inputs, selects, textareas, and dynamic attributes once, save them to Supabase, and get a reusable Template ID.
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E2DC] bg-white p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <CopyCheck className="h-5 w-5" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold">
              ID-Based Autofill & Tracking
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5B6270]">
              Fetch any template by its ID in the extension or edit it online, autofill React Seller Hub forms safely, and log every listed SKU & FSN.
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E2DC] bg-white p-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Store className="h-5 w-5" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold">
              Multi-Account Management
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5B6270]">
              Manage multiple Flipkart Seller accounts under one online workspace, switch active stores in the extension, and filter templates & listings per store.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
