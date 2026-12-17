import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "./supabase/config";
import { createServerSupabaseClient } from "./supabase/server";

export async function requireUser() {
  if (!isSupabaseConfigured()) {
    return { configured: false as const, user: null, supabase: null };
  }
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return { configured: false as const, user: null, supabase: null };
  }
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    redirect("/login");
  }
  return { configured: true as const, user: data.user, supabase };
}
