import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { hashPassword } from "@/lib/auth";
import { requireSuperAdminApi } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";

export async function OPTIONS() {
  return handleOptions();
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { ctx, error, status } = await requireSuperAdminApi(request);
  if (!ctx) {
    return jsonError(error || "Forbidden", status);
  }

  let body: {
    role?: string;
    is_active?: boolean;
    password?: string;
    username?: string | null;
    full_name?: string;
  };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.", 400);
  }

  if (id === ctx.user.id && body.is_active === false) {
    return jsonError("You cannot suspend your own Super Admin account.", 400);
  }
  if (id === ctx.user.id && body.role && body.role !== "super_admin") {
    return jsonError("You cannot demote your own Super Admin role.", 400);
  }

  const data: Record<string, unknown> = {};
  if (body.role !== undefined) {
    data.role = body.role === "super_admin" ? "super_admin" : "user";
  }
  if (body.is_active !== undefined) {
    data.isActive = Boolean(body.is_active);
  }
  if (body.full_name !== undefined) {
    data.fullName = body.full_name.trim();
  }
  if (body.username !== undefined) {
    data.username = body.username ? body.username.trim() : null;
  }
  if (body.password && body.password.trim()) {
    if (body.password.length < 6) {
      return jsonError("New password must be at least 6 characters.", 400);
    }
    data.passwordHash = hashPassword(body.password);
  }

  try {
    const updated = await prisma.user.update({
      where: { id },
      data,
      include: {
        _count: {
          select: { sellerAccounts: true, templates: true, listings: true },
        },
      },
    });

    return jsonOk({
      user: {
        id: updated.id,
        email: updated.email,
        username: updated.username,
        full_name: updated.fullName,
        role: updated.role,
        is_active: updated.isActive,
        created_at: updated.createdAt.toISOString(),
        counts: {
          accounts: updated._count.sellerAccounts,
          templates: updated._count.templates,
          listings: updated._count.listings,
        },
      },
    });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to update user.", 400);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { ctx, error, status } = await requireSuperAdminApi(request);
  if (!ctx) {
    return jsonError(error || "Forbidden", status);
  }

  if (id === ctx.user.id) {
    return jsonError("You cannot delete your own Super Admin account.", 400);
  }

  try {
    await prisma.user.delete({ where: { id } });
    return jsonOk({ deleted: true, id });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Failed to delete user.", 404);
  }
}
