import { AccountsClient } from "@/components/AccountsClient";
import { AppShell } from "@/components/AppShell";
import { SetupBanner } from "@/components/SetupBanner";
import { requireUser } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { serializeSellerAccount } from "@/lib/serializers";

export const dynamic = "force-dynamic";

export default async function AccountsPage() {
  const { configured, user, supabase } = await requireUser();

  if (!configured || !user || !supabase) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <SetupBanner />
      </div>
    );
  }

  const accountsRows = await prisma.sellerAccount.findMany({
    where: { userId: user.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });

  return (
    <AppShell userEmail={user.email ?? ""}>
      <AccountsClient
        userEmail={user.email ?? ""}
        initialAccounts={accountsRows.map(serializeSellerAccount)}
      />
    </AppShell>
  );
}
