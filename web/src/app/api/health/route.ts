import { handleOptions, jsonOk } from "@/lib/api-response";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function OPTIONS() {
  return handleOptions();
}

export async function GET() {
  return jsonOk({
    ok: true,
    service: "flipkart-listing-studio",
    supabaseConfigured: isSupabaseConfigured(),
    timestamp: new Date().toISOString(),
  });
}
