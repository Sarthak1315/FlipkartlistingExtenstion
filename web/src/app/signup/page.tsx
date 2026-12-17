"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Layers, Loader2 } from "lucide-react";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [storeName, setStoreName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });
      if (signUpErr) {
        setError(signUpErr.message);
        return;
      }

      if (data.session && storeName.trim()) {
        await fetch("/api/accounts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            account_name: storeName.trim(),
            store_email: email.trim(),
            is_default: true,
          }),
        });
      }

      if (data.session) {
        router.push("/dashboard");
        router.refresh();
      } else {
        setInfo(
          "Account created! Check your email inbox to confirm your address, then sign in."
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create account.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F6F5F1] px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-[#E5E2DC] bg-white p-8 shadow-sm">
        <Link href="/" className="inline-flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1D4ED8] text-white">
            <Layers className="h-4 w-4" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight">
            FlipList Studio
          </span>
        </Link>

        <h1 className="mt-6 font-display text-2xl font-bold text-[#14171F]">
          Create your online workspace
        </h1>
        <p className="mt-1.5 text-sm text-[#5B6270]">
          Start saving Flipkart listing templates and syncing with Chrome.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {error}
          </div>
        )}
        {info && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            {info}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#5B6270]">
              Default Seller Store Name (Optional)
            </label>
            <input
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="e.g. Apex Retail Hub"
              className="mt-1.5 w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-3.5 py-2.5 text-sm outline-none transition focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#5B6270]">
              Email address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seller@company.com"
              className="mt-1.5 w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-3.5 py-2.5 text-sm outline-none transition focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#5B6270]">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="mt-1.5 w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-3.5 py-2.5 text-sm outline-none transition focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1E40AF] disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {loading ? "Creating account..." : "Create Account"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#5B6270]">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-[#1D4ED8] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
