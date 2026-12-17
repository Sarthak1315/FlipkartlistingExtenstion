import { AppShell } from "@/components/AppShell";
import { DashboardClient } from "@/components/DashboardClient";
import { SetupBanner } from "@/components/SetupBanner";
import { requireUser } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import {
  serializeListing,
  serializeSellerAccount,
  serializeTemplate,
} from "@/lib/serializers";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { configured, user, supabase } = await requireUser();

  if (!configured || !user || !supabase) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <SetupBanner />
      </div>
    );
  }

  const [templatesRows, listingsRows, accountsRows] = await Promise.all([
    prisma.listingTemplate.findMany({
      where: { userId: user.id },
      include: {
        sellerAccount: {
          select: { id: true, accountName: true, sellerId: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    }),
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
  ]);

  return (
    <AppShell userEmail={user.email ?? ""}>
      <DashboardClient
        templates={templatesRows.map(serializeTemplate)}
        listings={listingsRows.map(serializeListing)}
        accounts={accountsRows.map(serializeSellerAccount)}
      />
    </AppShell>
  );
}
