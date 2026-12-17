"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Layers, Loader2 } from "lucide-react";
import { useState } from "react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Invalid email or password.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign in.");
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
          Sign in to your account
        </h1>
        <p className="mt-1.5 text-sm text-[#5B6270]">
          Access your saved Flipkart templates, listed items, and seller accounts.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#5B6270]">
              Email or User ID
            </label>
            <input
              type="text"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seller@company.com or SARTHAK"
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
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1.5 w-full rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] px-3.5 py-2.5 text-sm outline-none transition focus:border-[#1D4ED8] focus:bg-white"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1E40AF] disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[#5B6270]">
          Don&apos;t have an account?{" "}
          <Link href="/signup" className="font-semibold text-[#1D4ED8] hover:underline">
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}
