import type { NextRequest } from "next/server";
import { handleOptions, jsonError, jsonOk } from "@/lib/api-response";
import { requireSuperAdminApi } from "@/lib/auth-server";
import { prisma } from "@/lib/prisma";
import {
  serializeListing,
  serializeSellerAccount,
  serializeTemplate,
} from "@/lib/serializers";

export async function OPTIONS() {
  return handleOptions();
}

export async function GET(request: NextRequest) {
  const { ctx, error, status } = await requireSuperAdminApi(request);
  if (!ctx) {
    return jsonError(error || "Forbidden", status);
  }

  try {
    const [users, accounts, templates, listings] = await Promise.all([
      prisma.user.findMany({
        select: {
          id: true,
          email: true,
          username: true,
          fullName: true,
          role: true,
          isActive: true,
          createdAt: true,
          _count: {
            select: {
              sellerAccounts: true,
              templates: true,
              listings: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.sellerAccount.findMany({
        include: {
          user: { select: { id: true, email: true, username: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.listingTemplate.findMany({
        include: {
          user: { select: { id: true, email: true, username: true } },
          sellerAccount: {
            select: { id: true, accountName: true, sellerId: true },
          },
        },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.listing.findMany({
        include: {
          user: { select: { id: true, email: true, username: true } },
          sellerAccount: {
            select: { id: true, accountName: true, sellerId: true },
          },
          template: {
            select: { id: true, templateCode: true, name: true },
          },
        },
        orderBy: { listedAt: "desc" },
      }),
    ]);

    return jsonOk({
      users: users.map((u) => ({
        id: u.id,
        email: u.email,
        username: u.username,
        full_name: u.fullName,
        role: u.role,
        is_active: u.isActive,
        created_at: u.createdAt.toISOString(),
        counts: {
          accounts: u._count.sellerAccounts,
          templates: u._count.templates,
          listings: u._count.listings,
        },
      })),
      accounts: accounts.map((a) => ({
        ...serializeSellerAccount(a),
        owner_email: a.user.email,
        owner_username: a.user.username,
      })),
      templates: templates.map((t) => ({
        ...serializeTemplate(t),
        owner_email: t.user.email,
        owner_username: t.user.username,
      })),
      listings: listings.map((l) => ({
        ...serializeListing(l),
        owner_email: l.user.email,
        owner_username: l.user.username,
      })),
    });
  } catch (err) {
    return jsonError(err instanceof Error ? err.message : "Database error.", 500);
  }
}
