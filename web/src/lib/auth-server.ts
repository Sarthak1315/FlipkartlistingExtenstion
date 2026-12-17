import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import {
  isDatabaseConfigured,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "./auth";
import { prisma } from "./prisma";
import { isUuid } from "./template-helpers";

export type UserRole = "user" | "super_admin";

export interface AuthenticatedUser {
  id: string;
  email: string;
  username: string | null;
  fullName: string;
  role: UserRole;
  isActive: boolean;
}

export interface AuthContext {
  user: AuthenticatedUser;
  authMode: "bearer" | "cookie";
}

export async function getCurrentSessionUser(): Promise<AuthenticatedUser | null> {
  if (!isDatabaseConfigured()) return null;
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = verifySessionToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      email: true,
      username: true,
      fullName: true,
      role: true,
      isActive: true,
    },
  });
  if (!user || !user.isActive) return null;
  return {
    ...user,
    role: user.role === "super_admin" ? "super_admin" : "user",
  };
}

/**
 * Authenticates an API request using either:
 * 1. `Authorization: Bearer <token>` (used by the Chrome Extension)
 * 2. `fliplist_session` httpOnly cookie (used by the Next.js Web Dashboard)
 */
export async function getAuthenticatedContext(
  request: NextRequest
): Promise<{ ctx: AuthContext | null; error: string | null; status: number }> {
  if (!isDatabaseConfigured()) {
    return {
      ctx: null,
      error: "DATABASE_URL is not configured on the server.",
      status: 503,
    };
  }

  const authHeader = request.headers.get("authorization");
  let token: string | undefined;
  let authMode: "bearer" | "cookie" = "cookie";

  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    token = authHeader.slice(7).trim();
    authMode = "bearer";
    if (!token) {
      return { ctx: null, error: "Empty bearer token.", status: 401 };
    }
  } else {
    token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  }

  if (!token) {
    return { ctx: null, error: "Unauthorized. Please sign in.", status: 401 };
  }

  const payload = verifySessionToken(token);
  if (!payload) {
    return { ctx: null, error: "Invalid or expired session token.", status: 401 };
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      email: true,
      username: true,
      fullName: true,
      role: true,
      isActive: true,
    },
  });

  if (!user) {
    return { ctx: null, error: "User account not found.", status: 401 };
  }
  if (!user.isActive) {
    return { ctx: null, error: "This account is suspended. Contact Super Admin.", status: 403 };
  }

  return {
    ctx: {
      user: {
        ...user,
        role: user.role === "super_admin" ? "super_admin" : "user",
      },
      authMode,
    },
    error: null,
    status: 200,
  };
}

export async function requireSuperAdminApi(request: NextRequest) {
  const result = await getAuthenticatedContext(request);
  if (!result.ctx) return result;
  if (result.ctx.user.role !== "super_admin") {
    return {
      ctx: null,
      error: "Forbidden: Super Admin access required.",
      status: 403,
    };
  }
  return result;
}

/** True when the ID is blank (nothing to check) or is one of this user's own accounts. */
export async function ownsSellerAccount(
  userId: string,
  sellerAccountId: string | null | undefined
): Promise<boolean> {
  if (!sellerAccountId) return true;
  if (!isUuid(sellerAccountId)) return false;
  const count = await prisma.sellerAccount.count({ where: { id: sellerAccountId, userId } });
  return count > 0;
}
