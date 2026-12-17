import { createClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { getSupabaseConfig, isSupabaseConfigured } from "@/lib/supabase/config";

export async function OPTIONS() {
  return handleOptions();
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return jsonError("Supabase is not configured on this server.", 503);
  }

  let body: { refresh_token?: string };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  const refreshToken = body.refresh_token?.trim();
  if (!refreshToken) {
    return jsonError("refresh_token is required.", 400);
  }

  const { url, anonKey } = getSupabaseConfig();
  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.auth.refreshSession({
    refresh_token: refreshToken,
  });

  if (error || !data.session || !data.user) {
    return jsonError(error?.message || "Failed to refresh session.", 401);
  }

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
  });
}
