import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { prisma } from "@/lib/prisma";
import { serializeSellerAccount } from "@/lib/serializers";
import { getAuthenticatedContext } from "@/lib/supabase/server";

export async function OPTIONS() {
  return handleOptions();
}

export async function GET(request: NextRequest) {
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(error || "Unauthorized", status);
  }

  try {
    const sellerAccounts = await prisma.sellerAccount.findMany({
      where: { userId: ctx.user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    });

    return jsonOk({
      user: {
        id: ctx.user.id,
        email: ctx.user.email,
      },
      seller_accounts: sellerAccounts.map(serializeSellerAccount),
    });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Database error.", 500);
  }
}
