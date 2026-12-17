import { handleOptions, jsonOk } from "@/lib/api-response";
import { isDatabaseConfigured } from "@/lib/auth";

export async function OPTIONS() {
  return handleOptions();
}

export async function GET() {
  return jsonOk({
    ok: true,
    service: "flipkart-listing-studio",
    databaseConfigured: isDatabaseConfigured(),
    schema: "flipkart_listing_extenstion",
    timestamp: new Date().toISOString(),
  });
}
