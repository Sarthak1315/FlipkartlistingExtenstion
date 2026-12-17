import { NextResponse, type NextRequest } from "next/server";
import { jsonError } from "@/lib/api-response";
import { getAuthenticatedContext } from "@/lib/auth-server";
import {
  exchangeAuthorizationCode,
  persistFlipkartTokens,
  readCredentials,
} from "@/lib/flipkart-api";
import { isPartnerOAuthEnabled } from "@/lib/flipkart-helpers";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  if (!isPartnerOAuthEnabled()) return jsonError("Not found.", 404);
  const { ctx, error, status } = await getAuthenticatedContext(request);
  if (!ctx) return jsonError(error || "Unauthorized", status);

  const url = new URL(request.url);
  const code = url.searchParams.get("code")?.trim();
  const state = url.searchParams.get("state")?.trim();
  const oauthErr =
    url.searchParams.get("error_description") || url.searchParams.get("error");

  const redirectBase = `${url.origin}/accounts`;

  if (oauthErr) {
    return NextResponse.redirect(
      `${redirectBase}?fk_error=${encodeURIComponent(oauthErr)}`
    );
  }

  const rawCookie = request.cookies.get("fk_oauth_state")?.value;
  if (!rawCookie || !code || !state) {
    return NextResponse.redirect(
      `${redirectBase}?fk_error=${encodeURIComponent("Missing OAuth state or authorization code.")}`
    );
  }

  try {
    const parsed = JSON.parse(rawCookie) as {
      state: string;
      accountId: string;
    };
    if (parsed.state !== state) {
      return NextResponse.redirect(
        `${redirectBase}?fk_error=${encodeURIComponent("OAuth state mismatch (CSRF check failed).")}`
      );
    }

    const account = await prisma.sellerAccount.findFirst({
      where: { id: parsed.accountId, userId: ctx.user.id },
    });
    if (!account) {
      return NextResponse.redirect(
        `${redirectBase}?fk_error=${encodeURIComponent("Seller account not found.")}`
      );
    }

    const redirectUri = `${url.origin}/api/flipkart/oauth/callback`;
    const tokenData = await exchangeAuthorizationCode(readCredentials(account), {
      code,
      redirectUri,
      state,
    });

    await persistFlipkartTokens(account.id, tokenData);

    const res = NextResponse.redirect(`${redirectBase}?fk_connected=1`);
    res.cookies.delete("fk_oauth_state");
    return res;
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to complete Flipkart OAuth.";
    return NextResponse.redirect(
      `${redirectBase}?fk_error=${encodeURIComponent(msg)}`
    );
  }
}
