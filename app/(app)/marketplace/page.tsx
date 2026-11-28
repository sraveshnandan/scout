import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { PageHeader, PageShell, Section } from "@/components/app/page-placeholder";
import { MarketplaceView } from "@/components/app/marketplace-view";
import { getDbUser } from "@/lib/businesses";
import { getIntegrationsAction } from "@/app/actions/integrations";

export const dynamic = "force-dynamic";

export default async function MarketplacePage() {
  await cookies();
  const user = await getDbUser();
  if (!user) redirect("/sign-in");

  const { integrations } = await getIntegrationsAction();

  return (
    <PageShell>
      <PageHeader
        title="Marketplace"
        description="Connect your notification channels, company email inboxes, and CRM sequencing platforms."
      />
      <Section>
        <div className="p-6">
          <MarketplaceView initialIntegrations={integrations} />
        </div>
      </Section>
    </PageShell>
  );
}
