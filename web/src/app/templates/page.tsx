import { AppShell } from "@/components/AppShell";
import { SetupBanner } from "@/components/SetupBanner";
import { TemplatesClient } from "@/components/TemplatesClient";
import { requireUser } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { serializeSellerAccount, serializeTemplate } from "@/lib/serializers";

export const dynamic = "force-dynamic";

export default async function TemplatesPage() {
  const { configured, user } = await requireUser();

  if (!configured || !user) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <SetupBanner />
      </div>
    );
  }

  const [templatesRows, accountsRows] = await Promise.all([
    prisma.listingTemplate.findMany({
      where: { userId: user.id },
      include: {
        sellerAccount: {
          select: { id: true, accountName: true, sellerId: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.sellerAccount.findMany({
      where: { userId: user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    }),
  ]);

  return (
    <AppShell userEmail={user.email ?? ""} userRole={user.role}>
      <TemplatesClient
        initialTemplates={templatesRows.map(serializeTemplate)}
        accounts={accountsRows.map(serializeSellerAccount)}
      />
    </AppShell>
  );
}
