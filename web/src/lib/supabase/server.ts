import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient as createSupabaseClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { getSupabaseConfig, isSupabaseConfigured } from "./config";

export async function createServerSupabaseClient() {
  if (!isSupabaseConfigured()) {
    return null;
  }
  const cookieStore = await cookies();
  const { url, anonKey } = getSupabaseConfig();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Called from a Server Component where setting cookies is ignored.
        }
      },
    },
  });
}

export interface AuthContext {
  supabase: SupabaseClient;
  user: User;
  authMode: "bearer" | "cookie";
}

/**
 * Authenticates an API request using either:
 * 1. `Authorization: Bearer <access_token>` (used by the Chrome Extension)
 * 2. Supabase SSR session cookies (used by the Next.js Web Dashboard)
 */
export async function getAuthenticatedContext(
  request: NextRequest
): Promise<{ ctx: AuthContext | null; error: string | null; status: number }> {
  if (!isSupabaseConfigured()) {
    return {
      ctx: null,
      error: "Supabase is not configured on the server. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
      status: 503,
    };
  }

  const { url, anonKey } = getSupabaseConfig();
  const authHeader = request.headers.get("authorization");

  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (!token) {
      return { ctx: null, error: "Empty bearer token.", status: 401 };
    }
    const supabase = createSupabaseClient(url, anonKey, {
      global: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) {
      return { ctx: null, error: error?.message || "Invalid or expired access token.", status: 401 };
    }
    return {
      ctx: { supabase, user: data.user, authMode: "bearer" },
      error: null,
      status: 200,
    };
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return { ctx: null, error: "Supabase client unavailable.", status: 503 };
  }
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return { ctx: null, error: "Unauthorized. Please sign in.", status: 401 };
  }

  return {
    ctx: { supabase, user: data.user, authMode: "cookie" },
    error: null,
    status: 200,
  };
}
