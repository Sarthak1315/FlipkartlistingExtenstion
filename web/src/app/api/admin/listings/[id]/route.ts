import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { requireSuperAdminApi } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";

export async function OPTIONS() {
  return handleOptions();
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { ctx, error, status } = await requireSuperAdminApi(request);
  if (!ctx) {
    return jsonError(error || "Forbidden", status);
  }

  let body: { status?: string };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  const valid = ["listed", "draft", "qc_pending", "failed", "archived"];
  if (!body.status || !valid.includes(body.status)) {
    return jsonError("Invalid listing status.", 400);
  }

  try {
    const existing = await prisma.listing.findUnique({ where: { id } });
    if (existing?.syncedFromApi) {
      return jsonError(
        "This listing is live on Flipkart. Its owner must change the status through the Flipkart API.",
        409
      );
    }
    const updated = await prisma.listing.update({
      where: { id },
      data: { status: body.status },
    });
    return jsonOk({ id: updated.id, status: updated.status });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Listing not found.", 404);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { ctx, error, status } = await requireSuperAdminApi(request);
  if (!ctx) {
    return jsonError(error || "Forbidden", status);
  }

  try {
    await prisma.listing.delete({ where: { id } });
    return jsonOk({ deleted: true, id });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Listing not found.", 404);
  }
}
