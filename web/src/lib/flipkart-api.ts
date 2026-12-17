import type { SellerAccount as PrismaSellerAccount } from "@prisma/client";
import { decryptSecret, encryptSecret } from "./crypto";
import {
  buildBasicAuthHeader,
  collectFlipkartErrors,
  extractLocations,
  getFlipkartBaseUrl,
  MAX_SKUS_PER_CALL,
  type FlipkartListingDetails,
} from "./flipkart-helpers";
import { prisma } from "./prisma";

const REQUEST_TIMEOUT_MS = 25_000;

export class FlipkartApiError extends Error {
  constructor(
    message: string,
    readonly httpStatus = 0
  ) {
    super(message);
  }
}

async function request(
  path: string,
  init: RequestInit
): Promise<{ status: number; ok: boolean; body: Record<string, unknown> }> {
  let res: Response;
  let raw: string;
  try {
    res = await fetch(`${getFlipkartBaseUrl()}${path}`, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    raw = await res.text();
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "TimeoutError";
    throw new FlipkartApiError(
      timedOut
        ? "Flipkart did not reply in time. If you were sending a change it may still have gone through, so sync this SKU before trying again."
        : "Could not reach Flipkart. Check the connection and try again."
    );
  }
  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    // Some endpoints may answer with a bare array; keep it reachable under a key.
    body = Array.isArray(parsed) ? { items: parsed } : ((parsed ?? {}) as Record<string, unknown>);
  } catch {
    body = {};
  }
  return { status: res.status, ok: res.ok, body };
}

// ============================================================
// OAuth
// ============================================================

export interface FlipkartTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  refresh_token_expires_in?: number;
  scope?: string;
}

interface AppCredentials {
  appId: string;
  appSecret: string;
}

async function requestToken(
  credentials: AppCredentials,
  query: Record<string, string>
): Promise<FlipkartTokenResponse> {
  const res = await request(`/oauth-service/oauth/token?${new URLSearchParams(query)}`, {
    headers: {
      Authorization: buildBasicAuthHeader(credentials.appId, credentials.appSecret),
      Accept: "application/json",
    },
  });
  if (!res.ok || !res.body.access_token) {
    if (res.status === 401) {
      throw new FlipkartApiError(
        "Flipkart rejected these credentials. Check the Application ID and Application Secret.",
        401
      );
    }
    throw new FlipkartApiError(
      collectFlipkartErrors(res.body).join(" ") ||
        `Flipkart did not issue an access token (HTTP ${res.status}).`,
      res.status
    );
  }
  return res.body as unknown as FlipkartTokenResponse;
}

export function generateClientCredentialsToken(credentials: AppCredentials) {
  return requestToken(credentials, { grant_type: "client_credentials", scope: "Seller_Api" });
}

export function exchangeAuthorizationCode(
  credentials: AppCredentials,
  params: { code: string; redirectUri: string; state: string }
) {
  return requestToken(credentials, {
    redirect_uri: params.redirectUri,
    grant_type: "authorization_code",
    state: params.state,
    code: params.code,
  });
}

export function refreshFlipkartAccessToken(credentials: AppCredentials, refreshToken: string) {
  return requestToken(credentials, { grant_type: "refresh_token", refresh_token: refreshToken });
}

export async function checkFlipkartTokenExpiry(
  credentials: AppCredentials,
  tokenType: "access" | "refresh",
  token: string
): Promise<{ expired: boolean; expires_in: number }> {
  const qs = new URLSearchParams({ token_type: tokenType, token });
  const res = await request(`/oauth-service/oauth/token/expiry?${qs}`, {
    headers: {
      Authorization: buildBasicAuthHeader(credentials.appId, credentials.appSecret),
      "Content-Type": "application/json",
    },
  });
  if (!res.ok || typeof res.body.expired !== "boolean") {
    throw new FlipkartApiError(
      collectFlipkartErrors(res.body).join(" ") ||
        `Failed to check token expiry (HTTP ${res.status}).`,
      res.status
    );
  }
  return { expired: res.body.expired, expires_in: Number(res.body.expires_in ?? 0) };
}

/** Reads saved credentials, with a clear message for each way they can be unusable. */
export function readCredentials(account: PrismaSellerAccount): AppCredentials {
  const appId = account.appId.trim();
  if (!appId || !account.appSecretEnc) {
    throw new FlipkartApiError(
      `Add the Application ID and Application Secret for "${account.accountName}" in Accounts & API Settings first.`
    );
  }
  const appSecret = decryptSecret(account.appSecretEnc);
  if (!appSecret) {
    throw new FlipkartApiError(
      `The saved secret for "${account.accountName}" can't be read, usually because AUTH_SECRET changed on the server. Enter the Application Secret again.`
    );
  }
  return { appId, appSecret };
}

export async function persistFlipkartTokens(accountId: string, token: FlipkartTokenResponse) {
  const now = Date.now();
  const lifetime = Number(token.expires_in) || 60 * 24 * 60 * 60;
  return prisma.sellerAccount.update({
    where: { id: accountId },
    data: {
      accessTokenEnc: encryptSecret(token.access_token),
      tokenExpiresAt: new Date(now + lifetime * 1000),
      ...(token.refresh_token ? { refreshTokenEnc: encryptSecret(token.refresh_token) } : {}),
      ...(token.refresh_token_expires_in
        ? { refreshExpiresAt: new Date(now + Number(token.refresh_token_expires_in) * 1000) }
        : {}),
      tokenScope: token.scope || "Seller_Api",
      lastApiError: "",
    },
  });
}

async function recordApiError(accountId: string, message: string) {
  await prisma.sellerAccount.update({
    where: { id: accountId },
    data: { lastApiError: message.slice(0, 1000) },
  });
}

/** Gets a new token for the account, using whichever flow it is set up for. */
export async function renewFlipkartToken(
  account: PrismaSellerAccount
): Promise<PrismaSellerAccount> {
  try {
    const credentials = readCredentials(account);
    if (account.authFlow !== "authorization_code") {
      return await persistFlipkartTokens(
        account.id,
        await generateClientCredentialsToken(credentials)
      );
    }
    const refreshToken = decryptSecret(account.refreshTokenEnc);
    if (!refreshToken) {
      throw new FlipkartApiError(
        `"${account.accountName}" still has to be authorized on Flipkart.`
      );
    }
    return await persistFlipkartTokens(
      account.id,
      await refreshFlipkartAccessToken(credentials, refreshToken)
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not get a Flipkart token.";
    await recordApiError(account.id, message);
    throw err;
  }
}

/** Returns the account with a usable access token, renewing it when it is about to expire. */
export async function ensureValidFlipkartToken(
  account: PrismaSellerAccount
): Promise<PrismaSellerAccount> {
  const freshEnough =
    account.tokenExpiresAt && account.tokenExpiresAt.getTime() - Date.now() > 5 * 60 * 1000;
  if (freshEnough && decryptSecret(account.accessTokenEnc)) return account;
  return renewFlipkartToken(account);
}

// ============================================================
// Seller endpoints
// ============================================================

async function sellerRequest(
  account: PrismaSellerAccount,
  path: string,
  jsonBody?: unknown
): Promise<Record<string, unknown>> {
  const send = (acc: PrismaSellerAccount) =>
    request(path, {
      method: jsonBody === undefined ? "GET" : "POST",
      headers: {
        Authorization: `Bearer ${decryptSecret(acc.accessTokenEnc)}`,
        "Content-Type": "application/json; charset=utf-8",
        Accept: "application/json",
      },
      body: jsonBody === undefined ? undefined : JSON.stringify(jsonBody),
    });

  let res = await send(await ensureValidFlipkartToken(account));
  // Flipkart answers 401 for an expired or revoked token: get a new one and retry once.
  if (res.status === 401) res = await send(await renewFlipkartToken(account));

  if (!res.ok) {
    const message =
      collectFlipkartErrors(res.body).join(" ") ||
      (res.status === 401 || res.status === 403
        ? "Flipkart refused access. Check that this application has Seller API access."
        : `Flipkart returned an error (HTTP ${res.status}).`);
    await recordApiError(account.id, message);
    throw new FlipkartApiError(message, res.status);
  }
  return res.body;
}

export interface FlipkartSearchPage {
  listings: Array<{ sku: string; product_id: string; listing_id: string }>;
  nextPageId: string | null;
}

/** One page of every listing in the account. Returns IDs only, never prices or titles. */
export async function searchListings(
  account: PrismaSellerAccount,
  pageId: string | null
): Promise<FlipkartSearchPage> {
  const body = await sellerRequest(account, "/sellers/listings/v3/search", {
    filters: {},
    page_id: pageId,
  });
  const rows = Array.isArray(body.listings) ? (body.listings as Record<string, unknown>[]) : [];
  return {
    listings: rows
      .map((row) => ({
        sku: String(row.sku_id ?? "").trim(),
        product_id: String(row.product_id ?? "").trim(),
        listing_id: String(row.listing_id ?? "").trim(),
      }))
      .filter((row) => row.sku),
    nextPageId: body.has_more === true && body.next_page_id ? String(body.next_page_id) : null,
  };
}

export interface FlipkartDetailsResult {
  available: Record<string, FlipkartListingDetails>;
  unavailable: string[];
  invalid: string[];
}

/** Full details for up to 10 SKUs. */
export async function fetchListingDetails(
  account: PrismaSellerAccount,
  skus: string[]
): Promise<FlipkartDetailsResult> {
  if (skus.length > MAX_SKUS_PER_CALL) {
    throw new FlipkartApiError(`Flipkart allows at most ${MAX_SKUS_PER_CALL} SKUs per call.`);
  }
  const body = await sellerRequest(account, "/sellers/listings/v3/details", { sku_ids: skus });
  const list = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);
  return {
    available: (body.available ?? {}) as Record<string, FlipkartListingDetails>,
    unavailable: list(body.unavailable),
    invalid: list(body.invalid),
  };
}

export async function fetchLocations(account: PrismaSellerAccount) {
  return extractLocations(await sellerRequest(account, "/sellers/locations/allLocations"));
}

const WRITE_PATHS = {
  create: "/sellers/listings/v3",
  update: "/sellers/listings/v3/update",
  price: "/sellers/listings/v3/update/price",
  inventory: "/sellers/listings/v3/update/inventory",
} as const;

export function sendListingChange(
  account: PrismaSellerAccount,
  kind: keyof typeof WRITE_PATHS,
  payload: Record<string, unknown>
) {
  return sellerRequest(account, WRITE_PATHS[kind], payload);
}
