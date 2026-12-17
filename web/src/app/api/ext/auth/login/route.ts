import { createClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { serializeSellerAccount } from "@/lib/serializers";
import { getSupabaseConfig, isSupabaseConfigured } from "@/lib/supabase/config";

export async function OPTIONS() {
  return handleOptions();
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return jsonError("Supabase is not configured on this server.", 503);
  }

  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  const email = body.email?.trim();
  const password = body.password;

  if (!email || !password) {
    return jsonError("Email and password are required.", 400);
  }

  const { url, anonKey } = getSupabaseConfig();
  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.session || !data.user) {
    return jsonError(error?.message || "Invalid email or password.", 401);
  }

  const sellerAccounts = await prisma.sellerAccount.findMany({
    where: { userId: data.user.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });

  return jsonOk({
    user: {
      id: data.user.id,
      email: data.user.email,
    },
    session: {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: data.session.expires_at,
    },
    seller_accounts: sellerAccounts.map(serializeSellerAccount),
  });
}
