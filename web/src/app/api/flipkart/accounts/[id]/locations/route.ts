import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { getAuthenticatedContext } from "@/lib/auth-server";
import { fetchLocations } from "@/lib/flipkart-api";
import { prisma } from "@/lib/prisma";
import { isUuid } from "@/lib/template-helpers";

export async function OPTIONS() {
  return handleOptions();
}

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) return jsonError(error || "Unauthorized", status);
  if (!isUuid(id)) return jsonError("Seller account not found.", 404);

  try {
    const account = await prisma.sellerAccount.findFirst({ where: { id, userId: ctx.user.id } });
    if (!account) return jsonError("Seller account not found.", 404);
    const locations = await fetchLocations(account);
    if (!locations.length) {
      return jsonError(
        "Flipkart replied, but no location IDs were found. Type the ID from Seller Hub instead.",
        502
      );
    }
    return jsonOk({ locations });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Could not load locations.", 502);
  }
}
