import { redirect } from "next/navigation";
import { PageHeader, PageShell } from "@/components/app/page-placeholder";
import { ConnectSocials, type ConnectionView } from "@/components/app/connect-socials";
import { getDbUser } from "@/lib/businesses";
import { computersConfigured } from "@/lib/computer/client";
import { getComputerRow, listConnections } from "@/lib/computer/store";

export const dynamic = "force-dynamic";

export default async function ConnectPage() {
  const user = await getDbUser();
  if (!user) redirect("/sign-in");

  // Fast first paint from our DB; the client refreshes the live state from the server right away.
  const [row, connections] = await Promise.all([getComputerRow(user.id), listConnections(user.id)]);
  const initial: ConnectionView[] = connections.map((c) => ({
    platform: c.platform,
    status: c.status,
    accountHandle: c.accountHandle,
    lastVerifiedAt: c.lastVerifiedAt?.toISOString() ?? null,
  }));

  return (
    <PageShell>
      <PageHeader title="Connect socials" description="Sign in to the platforms your agent should search during a Deep search." />
      <ConnectSocials configured={computersConfigured()} initialState={row?.state ?? null} initialConnections={initial} />
    </PageShell>
  );
}
