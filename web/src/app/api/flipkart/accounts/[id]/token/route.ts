import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { getAuthenticatedContext } from "@/lib/auth-server";
import { decryptSecret } from "@/lib/crypto";
import {
  checkFlipkartTokenExpiry,
  readCredentials,
  renewFlipkartToken,
} from "@/lib/flipkart-api";
import { prisma } from "@/lib/prisma";
import { serializeSellerAccount } from "@/lib/serializers";
import { isUuid } from "@/lib/template-helpers";

export async function OPTIONS() {
  return handleOptions();
}

/** { action: "renew" } tests the credentials and stores a new token; { action: "expiry" } checks it. */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) return jsonError(error || "Unauthorized", status);
  if (!isUuid(id)) return jsonError("Seller account not found.", 404);

  const body = (await request.json().catch(() => ({}))) as { action?: string };

  try {
    const account = await prisma.sellerAccount.findFirst({ where: { id, userId: ctx.user.id } });
    if (!account) return jsonError("Seller account not found.", 404);

    if (body.action === "expiry") {
      const token = decryptSecret(account.accessTokenEnc);
      if (!token) return jsonError("No access token yet. Test the connection first.", 400);
      const expiry = await checkFlipkartTokenExpiry(readCredentials(account), "access", token);
      return jsonOk({ expiry });
    }

    return jsonOk({ account: serializeSellerAccount(await renewFlipkartToken(account)) });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Flipkart token request failed.", 502);
  }
}
