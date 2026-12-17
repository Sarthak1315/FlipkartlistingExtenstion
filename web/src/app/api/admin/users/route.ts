import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { hashPassword } from "@/lib/auth";
import { requireSuperAdminApi } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";

export async function OPTIONS() {
  return handleOptions();
}

export async function POST(request: NextRequest) {
  const { ctx, error, status } = await requireSuperAdminApi(request);
  if (!ctx) {
    return jsonError(error || "Forbidden", status);
  }

  let body: {
    email?: string;
    username?: string;
    password?: string;
    full_name?: string;
    role?: string;
    store_name?: string;
  };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  const email = body.email?.trim().toLowerCase();
  const username = body.username?.trim() || null;
  const password = body.password ?? "";
  const role = body.role === "super_admin" ? "super_admin" : "user";

  if (!email || !email.includes("@")) {
    return jsonError("Valid email address is required.", 400);
  }
  if (password.length < 6) {
    return jsonError("Password must be at least 6 characters.", 400);
  }

  try {
    const existing = await prisma.user.findFirst({
      where: {
        OR: [
          { email: { equals: email, mode: "insensitive" } },
          ...(username
            ? [{ username: { equals: username, mode: "insensitive" as const } }]
            : []),
        ],
      },
    });
    if (existing) {
      return jsonError("A user with that email or User ID already exists.", 409);
    }

    const created = await prisma.user.create({
      data: {
        email,
        username,
        passwordHash: hashPassword(password),
        fullName: body.full_name?.trim() ?? "",
        role,
        isActive: true,
        ...(body.store_name?.trim()
          ? {
              sellerAccounts: {
                create: {
                  accountName: body.store_name.trim(),
                  storeEmail: email,
                  isDefault: true,
                },
              },
            }
          : {}),
      },
      include: {
        _count: {
          select: { sellerAccounts: true, templates: true, listings: true },
        },
      },
    });

    return jsonOk(
      {
        user: {
          id: created.id,
          email: created.email,
          username: created.username,
          full_name: created.fullName,
          role: created.role,
          is_active: created.isActive,
          created_at: created.createdAt.toISOString(),
          counts: {
            accounts: created._count.sellerAccounts,
            templates: created._count.templates,
            listings: created._count.listings,
          },
        },
      },
      201
    );
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to create user.", 500);
  }
}
