import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { getAuthenticatedContext } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import { serializeTemplate } from "@/lib/serializers";
import { isUuid, normalizeTemplateCode } from "@/lib/template-helpers";

export async function OPTIONS() {
  return handleOptions();
}

export async function GET(request: NextRequest) {
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(error || "Unauthorized", status);
  }

  const { searchParams } = new URL(request.url);
  const rawQuery = searchParams.get("id")?.trim() ?? searchParams.get("q")?.trim() ?? "";

  if (!rawQuery) {
    return jsonError("Query parameter 'id' (Template ID, UUID, or Template Name) is required.", 400);
  }

  try {
    const normalized = normalizeTemplateCode(rawQuery);
    const tpl = await prisma.listingTemplate.findFirst({
      where: {
        userId: ctx.user.id,
        OR: [
          ...(isUuid(rawQuery) ? [{ id: rawQuery }] : []),
          { templateCode: normalized },
          { name: { equals: rawQuery, mode: "insensitive" } },
        ],
      },
      include: {
        sellerAccount: {
          select: { id: true, accountName: true, sellerId: true },
        },
      },
    });

    if (!tpl) {
      return jsonError(`No template found matching "${rawQuery}".`, 404);
    }

    return jsonOk({ template: serializeTemplate(tpl) });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Database error.", 500);
  }
}

export async function POST(request: NextRequest) {
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(error || "Unauthorized", status);
  }

  let body: { id?: string };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  const rawId = body.id?.trim() ?? "";
  if (!rawId) {
    return jsonError("Template id is required.", 400);
  }

  try {
    const normalized = normalizeTemplateCode(rawId);
    const existing = await prisma.listingTemplate.findFirst({
      where: {
        userId: ctx.user.id,
        OR: [
          ...(isUuid(rawId) ? [{ id: rawId }] : []),
          { templateCode: normalized },
          { name: { equals: rawId, mode: "insensitive" } },
        ],
      },
    });

    if (!existing) {
      return jsonError(`Template "${rawId}" not found.`, 404);
    }

    const updated = await prisma.listingTemplate.update({
      where: { id: existing.id },
      data: {
        usageCount: { increment: 1 },
        lastUsedAt: new Date(),
      },
      include: {
        sellerAccount: {
          select: { id: true, accountName: true, sellerId: true },
        },
      },
    });

    return jsonOk({ template: serializeTemplate(updated) });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Database error.", 500);
  }
}
