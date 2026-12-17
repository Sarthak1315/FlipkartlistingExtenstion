import { AppShell } from "@/components/AppShell";
import { ListingsClient } from "@/components/ListingsClient";
import { SetupBanner } from "@/components/SetupBanner";
import { requireUser } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import {
  serializeListing,
  serializeSellerAccount,
  serializeTemplate,
} from "@/lib/serializers";

export const dynamic = "force-dynamic";

export default async function ListingsPage() {
  const { configured, user } = await requireUser();

  if (!configured || !user) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <SetupBanner />
      </div>
    );
  }

  const [listingsRows, accountsRows, templatesRows] = await Promise.all([
    prisma.listing.findMany({
      where: { userId: user.id },
      include: {
        sellerAccount: {
          select: { id: true, accountName: true, sellerId: true },
        },
        template: {
          select: { id: true, templateCode: true, name: true },
        },
      },
      orderBy: { listedAt: "desc" },
    }),
    prisma.sellerAccount.findMany({
      where: { userId: user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    }),
    prisma.listingTemplate.findMany({
      where: { userId: user.id },
      include: {
        sellerAccount: {
          select: { id: true, accountName: true, sellerId: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  return (
    <AppShell userEmail={user.email ?? ""} userRole={user.role}>
      <ListingsClient
        initialListings={listingsRows.map(serializeListing)}
        accounts={accountsRows.map(serializeSellerAccount)}
        templates={templatesRows.map(serializeTemplate)}
      />
    </AppShell>
  );
}
