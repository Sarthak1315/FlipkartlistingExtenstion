import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { getAuthenticatedContext } from "@/lib/auth-server";
import { decryptSecret } from "@/lib/crypto";
import {
  checkFlipkartTokenExpiry,
  generateClientCredentialsToken,
  persistFlipkartTokens,
  refreshFlipkartAccessToken,
} from "@/lib/flipkart-api";
import { prisma } from "@/lib/prisma";
import { serializeSellerAccount } from "@/lib/serializers";

export async function OPTIONS() {
  return handleOptions();
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(error || "Unauthorized", status);
  }

  let body: { action?: "generate" | "refresh" | "expiry"; token_type?: "access" | "refresh" };
  try {
    body = await request.json();
  } catch {
    body = { action: "generate" };
  }

  const account = await prisma.sellerAccount.findFirst({
    where: { id, userId: ctx.user.id },
  });
  if (!account) {
    return jsonError("Seller account not found.", 404);
  }

  const appId = account.appId.trim();
  const appSecret = decryptSecret(account.appSecretEnc);
  if (!appId || !appSecret) {
    return jsonError(
      "Flipkart Application ID and Application Secret must be saved on this account first.",
      400
    );
  }

  const action = body.action || "generate";

  try {
    if (action === "expiry") {
      const tokenType = body.token_type === "refresh" ? "refresh" : "access";
      const token =
        tokenType === "refresh"
          ? decryptSecret(account.refreshTokenEnc)
          : decryptSecret(account.accessTokenEnc);
      if (!token) {
        return jsonError(`No ${tokenType} token stored for this account yet.`, 400);
      }
      const expiry = await checkFlipkartTokenExpiry({
        appId,
        appSecret,
        tokenType,
        token,
        environment: account.environment,
      });
      return jsonOk({ expiry });
    }

    if (action === "refresh") {
      const refreshToken = decryptSecret(account.refreshTokenEnc);
      if (!refreshToken) {
        if (account.authFlow === "client_credentials") {
          const tokenData = await generateClientCredentialsToken({
            appId,
            appSecret,
            environment: account.environment,
          });
          const updated = await persistFlipkartTokens(account.id, tokenData);
          return jsonOk({ account: serializeSellerAccount(updated) });
        }
        return jsonError("No refresh_token stored. Authorize via Flipkart first.", 400);
      }

      const tokenData = await refreshFlipkartAccessToken({
        appId,
        appSecret,
        refreshToken,
        environment: account.environment,
      });
      const updated = await persistFlipkartTokens(account.id, tokenData);
      return jsonOk({ account: serializeSellerAccount(updated) });
    }

    // Default: generate via client_credentials (Self Access Application)
    const tokenData = await generateClientCredentialsToken({
      appId,
      appSecret,
      environment: account.environment,
    });
    const updated = await persistFlipkartTokens(account.id, tokenData);
    return jsonOk({ account: serializeSellerAccount(updated) });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Flipkart token operation failed.";
    await prisma.sellerAccount.update({
      where: { id: account.id },
      data: { lastApiError: message },
    });
    return jsonError(message, 400);
  }
}
