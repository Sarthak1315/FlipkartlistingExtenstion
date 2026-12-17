import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { requireSuperAdminApi } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";

export async function OPTIONS() {
  return handleOptions();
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
    await prisma.listingTemplate.delete({ where: { id } });
    return jsonOk({ deleted: true, id });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Template not found.", 404);
  }
}
