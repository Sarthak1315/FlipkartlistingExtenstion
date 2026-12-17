import { Prisma } from "@prisma/client";
import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { serializeTemplate } from "@/lib/serializers";
import { getAuthenticatedContext, ownsSellerAccount } from "@/lib/auth-server";
import {
  extractSummaryFromFields,
  isUuid,
  normalizeTemplateCode,
  sanitizeCapturedFields,
} from "@/lib/template-helpers";

export async function OPTIONS() {
  return handleOptions();
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(error || "Unauthorized", status);
  }

  try {
    const normalized = normalizeTemplateCode(id);
    const tpl = await prisma.listingTemplate.findFirst({
      where: {
        userId: ctx.user.id,
        ...(isUuid(id)
          ? { OR: [{ id }, { templateCode: normalized }] }
          : { templateCode: normalized }),
      },
      include: {
        sellerAccount: {
          select: { id: true, accountName: true, sellerId: true },
        },
      },
    });

    if (!tpl) {
      return jsonError("Template not found.", 404);
    }

    return jsonOk({ template: serializeTemplate(tpl) });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Database error.", 500);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(error || "Unauthorized", status);
  }

  let body: {
    name?: string;
    template_code?: string;
    seller_account_id?: string | null;
    category?: string;
    brand?: string;
    fields?: unknown;
    summary?: Record<string, unknown>;
  };

  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  try {
    const existing = await prisma.listingTemplate.findFirst({
      where: { id, userId: ctx.user.id },
    });
    if (!existing) {
      return jsonError("Template not found.", 404);
    }
    if (!(await ownsSellerAccount(ctx.user.id, body.seller_account_id))) {
      return jsonError("Seller account not found.", 404);
    }

    const updates: Prisma.ListingTemplateUpdateInput = {};
    if (body.name !== undefined) {
      const trimmed = body.name.trim();
      if (!trimmed) return jsonError("Template name cannot be empty.", 400);
      updates.name = trimmed;
    }
    if (body.template_code !== undefined) {
      const normalized = normalizeTemplateCode(body.template_code);
      if (!normalized) return jsonError("template_code cannot be empty.", 400);
      updates.templateCode = normalized;
    }
    if (body.seller_account_id !== undefined) {
      updates.sellerAccount = body.seller_account_id
        ? { connect: { id: body.seller_account_id } }
        : { disconnect: true };
    }
    if (body.category !== undefined) updates.category = body.category.trim();
    if (body.brand !== undefined) updates.brand = body.brand.trim();

    if (body.fields !== undefined) {
      const sanitized = sanitizeCapturedFields(body.fields);
      updates.fields = sanitized as unknown as Prisma.InputJsonValue;
      updates.summary = extractSummaryFromFields(
        sanitized,
        body.summary
      ) as unknown as Prisma.InputJsonValue;
    } else if (body.summary !== undefined) {
      updates.summary = body.summary as unknown as Prisma.InputJsonValue;
    }

    const updated = await prisma.listingTemplate.update({
      where: { id: existing.id },
      data: updates,
      include: {
        sellerAccount: {
          select: { id: true, accountName: true, sellerId: true },
        },
      },
    });

    return jsonOk({ template: serializeTemplate(updated) });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return jsonError("A template with that Template ID already exists.", 409);
    }
    return jsonError(err instanceof Error ? err.message : "Failed to update template.", 500);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(error || "Unauthorized", status);
  }

  try {
    await prisma.listingTemplate.deleteMany({
      where: { id, userId: ctx.user.id },
    });
    return jsonOk({ deleted: true, id });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to delete template.", 500);
  }
}
