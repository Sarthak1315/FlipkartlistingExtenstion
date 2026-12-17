import { AdminClient } from "@/components/AdminClient";
import { AppShell } from "@/components/AppShell";
import { SetupBanner } from "@/components/SetupBanner";
import { requireSuperAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import {
  serializeListing,
  serializeSellerAccount,
  serializeTemplate,
} from "@/lib/serializers";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const { configured, user } = await requireSuperAdmin();

  if (!configured || !user) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <SetupBanner />
      </div>
    );
  }

  const [usersRows, accountsRows, templatesRows, listingsRows] =
    await Promise.all([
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

  return (
    <AppShell userEmail={user.username || user.email} userRole={user.role}>
      <AdminClient
        currentUserId={user.id}
        initialUsers={usersRows.map((u) => ({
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
        }))}
        initialAccounts={accountsRows.map((a) => ({
          ...serializeSellerAccount(a),
          owner_email: a.user.email,
          owner_username: a.user.username,
        }))}
        initialTemplates={templatesRows.map((t) => ({
          ...serializeTemplate(t),
          owner_email: t.user.email,
          owner_username: t.user.username,
        }))}
        initialListings={listingsRows.map((l) => ({
          ...serializeListing(l),
          owner_email: l.user.email,
          owner_username: l.user.username,
        }))}
      />
    </AppShell>
  );
}
