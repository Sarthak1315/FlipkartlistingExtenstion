import type { SellerAccount as PrismaSellerAccount } from "@prisma/client";
import { decryptSecret, encryptSecret } from "./crypto";
import {
  buildAuthorizationUrl,
  buildBasicAuthHeader,
  buildFlipkartCreatePayload,
  getFlipkartBaseUrl,
  type FlipkartAuthFlow,
  type FlipkartEnvironment,
  type FlipkartListingMutationInput,
} from "./flipkart-helpers";
import { prisma } from "./prisma";

export {
  buildAuthorizationUrl,
  buildBasicAuthHeader,
  buildFlipkartCreatePayload,
  getFlipkartBaseUrl,
  type FlipkartAuthFlow,
  type FlipkartEnvironment,
  type FlipkartListingMutationInput,
};

export interface FlipkartTokenResponse {
  access_token: string;
  token_type?: string;
  refresh_token?: string;
  expires_in?: number;
  refresh_token_expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

export interface FlipkartTokenExpiryResponse {
  expired: boolean;
  token_type: string;
  expires_in: number;
}

async function parseJsonResponse<T>(res: Response): Promise<T & { _status: number }> {
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    parsed = { raw: text };
  }
  return { ...(parsed as T), _status: res.status };
}

export async function generateClientCredentialsToken(params: {
  appId: string;
  appSecret: string;
  environment?: string;
}): Promise<FlipkartTokenResponse> {
  const baseUrl = getFlipkartBaseUrl(params.environment);
  const url = `${baseUrl}/oauth-service/oauth/token?grant_type=client_credentials&scope=Seller_Api`;

  const res = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: buildBasicAuthHeader(params.appId, params.appSecret),
      Accept: "application/json",
    },
    cache: "no-store",
  });

  const data = await parseJsonResponse<FlipkartTokenResponse>(res);
  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description ||
        data.error ||
        `Flipkart OAuth failed (HTTP ${res.status}). Check App ID and App Secret.`
    );
  }
  return data;
}

// Authorization URL builder imported from ./flipkart-helpers

export async function exchangeAuthorizationCode(params: {
  appId: string;
  appSecret: string;
  code: string;
  redirectUri: string;
  state: string;
  environment?: string;
}): Promise<FlipkartTokenResponse> {
  const baseUrl = getFlipkartBaseUrl(params.environment);
  const qs = new URLSearchParams({
    redirect_uri: params.redirectUri,
    grant_type: "authorization_code",
    state: params.state,
    code: params.code,
  });
  const url = `${baseUrl}/oauth-service/oauth/token?${qs.toString()}`;

  const res = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: buildBasicAuthHeader(params.appId, params.appSecret),
      Accept: "application/json",
    },
    cache: "no-store",
  });

  const data = await parseJsonResponse<FlipkartTokenResponse>(res);
  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description ||
        data.error ||
        `Failed to exchange Flipkart authorization code (HTTP ${res.status}).`
    );
  }
  return data;
}

export async function refreshFlipkartAccessToken(params: {
  appId: string;
  appSecret: string;
  refreshToken: string;
  environment?: string;
}): Promise<FlipkartTokenResponse> {
  const baseUrl = getFlipkartBaseUrl(params.environment);
  const qs = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: params.refreshToken,
  });
  const url = `${baseUrl}/oauth-service/oauth/token?${qs.toString()}`;

  const res = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: buildBasicAuthHeader(params.appId, params.appSecret),
      Accept: "application/json",
    },
    cache: "no-store",
  });

  const data = await parseJsonResponse<FlipkartTokenResponse>(res);
  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description ||
        data.error ||
        `Failed to refresh Flipkart access token (HTTP ${res.status}).`
    );
  }
  return data;
}

export async function checkFlipkartTokenExpiry(params: {
  appId: string;
  appSecret: string;
  tokenType: "access" | "refresh";
  token: string;
  environment?: string;
}): Promise<FlipkartTokenExpiryResponse> {
  const baseUrl = getFlipkartBaseUrl(params.environment);
  const qs = new URLSearchParams({
    token_type: params.tokenType,
    token: params.token,
  });
  const url = `${baseUrl}/oauth-service/oauth/token/expiry?${qs.toString()}`;

  const res = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: buildBasicAuthHeader(params.appId, params.appSecret),
      "Content-Type": "application/json",
    },
    cache: "no-store",
  });

  const data = await parseJsonResponse<FlipkartTokenExpiryResponse & { error_description?: string; error?: string }>(res);
  if (!res.ok || typeof data.expired !== "boolean") {
    throw new Error(
      data.error_description ||
        data.error ||
        `Failed to check token expiry (HTTP ${res.status}).`
    );
  }
  return {
    expired: data.expired,
    token_type: data.token_type,
    expires_in: Number(data.expires_in ?? 0),
  };
}

export async function persistFlipkartTokens(
  accountId: string,
  tokenData: FlipkartTokenResponse
) {
  const now = Date.now();
  const expiresAt = tokenData.expires_in
    ? new Date(now + Number(tokenData.expires_in) * 1000)
    : new Date(now + 60 * 24 * 60 * 60 * 1000);
  const refreshExpiresAt = tokenData.refresh_token_expires_in
    ? new Date(now + Number(tokenData.refresh_token_expires_in) * 1000)
    : undefined;

  return prisma.sellerAccount.update({
    where: { id: accountId },
    data: {
      accessTokenEnc: encryptSecret(tokenData.access_token),
      ...(tokenData.refresh_token
        ? { refreshTokenEnc: encryptSecret(tokenData.refresh_token) }
        : {}),
      tokenExpiresAt: expiresAt,
      ...(refreshExpiresAt ? { refreshExpiresAt } : {}),
      tokenScope: tokenData.scope || "Seller_Api",
      lastApiError: "",
    },
  });
}

export async function ensureValidFlipkartToken(
  account: PrismaSellerAccount,
  forceRefresh = false
): Promise<{ accessToken: string; account: PrismaSellerAccount }> {
  const appId = account.appId.trim();
  const appSecret = decryptSecret(account.appSecretEnc);

  if (!appId || !appSecret) {
    throw new Error(
      `Flipkart App ID and App Secret are not configured for "${account.accountName}". Open Account Settings to add them.`
    );
  }

  const storedAccessToken = decryptSecret(account.accessTokenEnc);
  const expiresSoon =
    !account.tokenExpiresAt ||
    account.tokenExpiresAt.getTime() - Date.now() < 5 * 60 * 1000;

  if (!forceRefresh && storedAccessToken && !expiresSoon) {
    return { accessToken: storedAccessToken, account };
  }

  try {
    const refreshToken = decryptSecret(account.refreshTokenEnc);
    let tokenData: FlipkartTokenResponse;

    if (account.authFlow === "authorization_code") {
      if (!refreshToken) {
        throw new Error(
          `Third-party authorization required for "${account.accountName}". Click "Authorize on Flipkart" in Account Settings.`
        );
      }
      tokenData = await refreshFlipkartAccessToken({
        appId,
        appSecret,
        refreshToken,
        environment: account.environment,
      });
    } else {
      tokenData = await generateClientCredentialsToken({
        appId,
        appSecret,
        environment: account.environment,
      });
    }

    const updated = await persistFlipkartTokens(account.id, tokenData);
    return { accessToken: tokenData.access_token, account: updated };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Flipkart token refresh failed.";
    await prisma.sellerAccount.update({
      where: { id: account.id },
      data: { lastApiError: message },
    });
    throw new Error(message);
  }
}

async function flipkartSellerFetch<T>(
  account: PrismaSellerAccount,
  path: string,
  init: RequestInit = {}
): Promise<{ data: T; status: number; account: PrismaSellerAccount }> {
  let { accessToken, account: freshAccount } = await ensureValidFlipkartToken(account, false);
  const baseUrl = getFlipkartBaseUrl(freshAccount.environment);

  const doFetch = async (token: string) =>
    fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json; charset=utf-8",
        Accept: "application/json",
        ...(init.headers || {}),
      },
      cache: "no-store",
    });

  let res = await doFetch(accessToken);

  // Per Flipkart docs: 401 means token expired -> regenerate and retry once
  if (res.status === 401) {
    const refreshed = await ensureValidFlipkartToken(freshAccount, true);
    accessToken = refreshed.accessToken;
    freshAccount = refreshed.account;
    res = await doFetch(accessToken);
  }

  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    parsed = { raw: text };
  }

  if (!res.ok) {
    const errMsg =
      String(
        parsed.message ||
          parsed.error_description ||
          parsed.error ||
          `Flipkart API request failed (HTTP ${res.status}).`
      );
    await prisma.sellerAccount.update({
      where: { id: freshAccount.id },
      data: { lastApiError: errMsg },
    });
    throw new Error(errMsg);
  }

  return { data: parsed as T, status: res.status, account: freshAccount };
}

// ============================================================
// Flipkart Marketplace Seller API v3 — Listings Endpoints
// ============================================================

export interface FlipkartListingItem {
  listing_id?: string;
  product_id?: string;
  sku?: string;
  title?: string;
  product_title?: string;
  vertical?: string;
  category?: string;
  price?: {
    mrp?: number;
    selling_price?: number;
    currency?: string;
  };
  tax?: {
    hsn?: string;
    tax_code?: string;
  };
  listing_status?: string;
  fulfillment_profile?: string;
  fulfillment?: {
    dispatch_sla?: number;
    shipping_provider?: string;
    procurement_type?: string;
  };
  locations?: Array<{
    id?: string;
    status?: string;
    inventory?: number;
  }>;
  packages?: Array<{
    name?: string;
    dimensions?: { length?: number; breadth?: number; height?: number };
    weight?: number;
  }>;
  [key: string]: unknown;
}

export interface FlipkartSkuBatchResponse {
  available?: Record<string, FlipkartListingItem>;
  unavailable?: string[];
  invalid?: string[];
}

export interface FlipkartSearchResponse {
  has_more?: boolean;
  next_page_id?: string;
  listings?: FlipkartListingItem[];
  products?: FlipkartListingItem[];
  available?: Record<string, FlipkartListingItem>;
  [key: string]: unknown;
}

export async function fetchFlipkartListingsBySkus(
  account: PrismaSellerAccount,
  skus: string[]
) {
  const cleanSkus = skus.map((s) => s.trim()).filter(Boolean).slice(0, 10);
  if (!cleanSkus.length) {
    throw new Error("At least one SKU ID is required.");
  }
  const encoded = cleanSkus.map(encodeURIComponent).join(",");
  return flipkartSellerFetch<FlipkartSkuBatchResponse>(
    account,
    `/sellers/listings/v3/${encoded}`,
    { method: "GET" }
  );
}

export async function searchFlipkartListings(
  account: PrismaSellerAccount,
  options: {
    listingStatus?: "ACTIVE" | "INACTIVE";
    pageId?: string | null;
    batchNo?: number;
  } = {}
) {
  // Try standard /sellers/listings/v3/search first; fallback to /sellers/listings/v3/product/search if 404
  try {
    return await flipkartSellerFetch<FlipkartSearchResponse>(
      account,
      "/sellers/listings/v3/search",
      {
        method: "POST",
        body: JSON.stringify({
          ...(options.listingStatus ? { listing_status: options.listingStatus } : {}),
          page_id: options.pageId ?? null,
        }),
      }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (!msg.includes("404")) throw err;
    return flipkartSellerFetch<FlipkartSearchResponse>(
      account,
      "/sellers/listings/v3/product/search",
      {
        method: "POST",
        body: JSON.stringify({
          batchNo: options.batchNo ?? 0,
        }),
      }
    );
  }
}

// FlipkartListingMutationInput & buildFlipkartCreatePayload imported from ./flipkart-helpers

export async function createFlipkartListing(
  account: PrismaSellerAccount,
  input: FlipkartListingMutationInput
) {
  return flipkartSellerFetch<Record<string, unknown>>(
    account,
    "/sellers/listings/v3",
    {
      method: "POST",
      body: JSON.stringify(buildFlipkartCreatePayload(input)),
    }
  );
}

export async function updateFlipkartListing(
  account: PrismaSellerAccount,
  input: FlipkartListingMutationInput
) {
  return flipkartSellerFetch<Record<string, unknown>>(
    account,
    "/sellers/listings/v3/update",
    {
      method: "POST",
      body: JSON.stringify(buildFlipkartCreatePayload(input)),
    }
  );
}

export async function updateFlipkartListingPrice(
  account: PrismaSellerAccount,
  params: { sku: string; mrp: number; selling_price: number }
) {
  return flipkartSellerFetch<Record<string, unknown>>(
    account,
    "/sellers/listings/v3/update/price",
    {
      method: "POST",
      body: JSON.stringify({
        [params.sku]: {
          price: {
            mrp: Number(params.mrp),
            selling_price: Number(params.selling_price),
            currency: "INR",
          },
        },
      }),
    }
  );
}

export async function updateFlipkartListingInventory(
  account: PrismaSellerAccount,
  params: { sku: string; inventory: number; location_id?: string }
) {
  return flipkartSellerFetch<Record<string, unknown>>(
    account,
    "/sellers/listings/v3/update/inventory",
    {
      method: "POST",
      body: JSON.stringify({
        [params.sku]: {
          locations: [
            {
              id: params.location_id?.trim() || "WH",
              inventory: Number(params.inventory),
            },
          ],
        },
      }),
    }
  );
}
