import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { SetupBanner } from "@/components/SetupBanner";
import { TemplateDetailClient } from "@/components/TemplateDetailClient";
import { requireUser } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import {
  serializeListing,
  serializeSellerAccount,
  serializeTemplate,
} from "@/lib/serializers";
import { isUuid, normalizeTemplateCode } from "@/lib/template-helpers";

export const dynamic = "force-dynamic";

export default async function TemplateDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { configured, user, supabase } = await requireUser();

  if (!configured || !user || !supabase) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <SetupBanner />
      </div>
    );
  }

  const normalized = normalizeTemplateCode(id);
  const templateRow = await prisma.listingTemplate.findFirst({
    where: {
      userId: user.id,
      ...(isUuid(id)
        ? { OR: [{ id }, { templateCode: normalized }] }
        : { templateCode: normalized }),
    },
    include: {
      sellerAccount: {
        select: { id: true, accountName: true, sellerId: true },
      },
    },
  });

  if (!templateRow) {
    notFound();
  }

  const [accountsRows, listingsRows] = await Promise.all([
    prisma.sellerAccount.findMany({
      where: { userId: user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
    }),
    prisma.listing.findMany({
      where: { userId: user.id, templateId: templateRow.id },
      orderBy: { listedAt: "desc" },
    }),
  ]);

  return (
    <AppShell userEmail={user.email ?? ""}>
      <TemplateDetailClient
        template={serializeTemplate(templateRow)}
        accounts={accountsRows.map(serializeSellerAccount)}
        relatedListings={listingsRows.map((l) => serializeListing(l))}
      />
    </AppShell>
  );
}
