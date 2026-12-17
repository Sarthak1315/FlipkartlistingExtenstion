import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import {
  isDatabaseConfigured,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "./auth";
import { prisma } from "./prisma";

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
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
    select: { id: true, email: true, fullName: true },
  });
  return user;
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
    select: { id: true, email: true, fullName: true },
  });

  if (!user) {
    return { ctx: null, error: "User account not found.", status: 401 };
  }

  return {
    ctx: { user, authMode },
    error: null,
    status: 200,
  };
}
