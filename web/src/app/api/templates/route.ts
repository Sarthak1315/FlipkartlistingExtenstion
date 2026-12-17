import { Prisma } from "@prisma/client";
import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { serializeTemplate } from "@/lib/serializers";
import { getAuthenticatedContext, ownsSellerAccount } from "@/lib/auth-server";
import {
  extractSummaryFromFields,
  generateTemplateCode,
  normalizeTemplateCode,
  sanitizeCapturedFields,
} from "@/lib/template-helpers";

export async function OPTIONS() {
  return handleOptions();
}

export async function GET(request: NextRequest) {
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(error || "Unauthorized", status);
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const sellerAccountId = searchParams.get("seller_account_id")?.trim() ?? "";
  const category = searchParams.get("category")?.trim() ?? "";

  try {
    const where: Prisma.ListingTemplateWhereInput = {
      userId: ctx.user.id,
      ...(sellerAccountId ? { sellerAccountId } : {}),
      ...(category ? { category: { contains: category, mode: "insensitive" } } : {}),
      ...(q
        ? {
            OR: [
              { templateCode: { contains: q, mode: "insensitive" } },
              { name: { contains: q, mode: "insensitive" } },
              { brand: { contains: q, mode: "insensitive" } },
              { category: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const rows = await prisma.listingTemplate.findMany({
      where,
      include: {
        sellerAccount: {
          select: { id: true, accountName: true, sellerId: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    return jsonOk({ templates: rows.map(serializeTemplate) });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Database error.", 500);
  }
}

export async function POST(request: NextRequest) {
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
    source_url?: string;
    fields?: unknown;
    summary?: Record<string, unknown>;
  };

  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  const name = body.name?.trim();
  if (!name) {
    return jsonError("Template name is required.", 400);
  }

  const fields = sanitizeCapturedFields(body.fields);
  const summary = extractSummaryFromFields(fields, body.summary);
  const templateCode = body.template_code?.trim()
    ? normalizeTemplateCode(body.template_code)
    : generateTemplateCode();

  try {
    if (!(await ownsSellerAccount(ctx.user.id, body.seller_account_id))) {
      return jsonError("Seller account not found.", 404);
    }

    const created = await prisma.listingTemplate.create({
      data: {
        userId: ctx.user.id,
        templateCode,
        sellerAccountId: body.seller_account_id || null,
        name,
        category: body.category?.trim() || summary.category || "",
        brand: body.brand?.trim() || summary.brand || "",
        sourceUrl: body.source_url?.trim() || "",
        fields: fields as unknown as Prisma.InputJsonValue,
        summary: summary as unknown as Prisma.InputJsonValue,
      },
      include: {
        sellerAccount: {
          select: { id: true, accountName: true, sellerId: true },
        },
      },
    });

    return jsonOk({ template: serializeTemplate(created) }, 201);
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return jsonError(
        `Template ID "${templateCode}" already exists. Please choose another ID.`,
        409
      );
    }
    return jsonError(err instanceof Error ? err.message : "Failed to save template.", 500);
  }
}
