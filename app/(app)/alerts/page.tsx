import { PageHeader, PageShell } from "@/components/app/page-placeholder";
import { AlertsManager } from "@/components/app/alerts-manager";
import { getBusinessSwitcherData, getDbUser } from "@/lib/businesses";
import { db, leadAlerts } from "@/db";
import { eq } from "drizzle-orm";

export default async function AlertsPage() {
  const user = await getDbUser();
  if (!user) return null;

  const [{ businesses, activeId }, alerts] = await Promise.all([
    getBusinessSwitcherData(user.id),
    db.select().from(leadAlerts).where(eq(leadAlerts.userId, user.id)).orderBy(leadAlerts.createdAt),
  ]);

  return (
    <PageShell>
      <PageHeader
        title="Speed-to-Lead Webhook Alerts"
        description="Instant Slack and Discord alerts dispatched the exact moment an intent-qualified prospect (Score ≥ 80) is discovered."
      />
      <AlertsManager
        initialAlerts={alerts}
        businesses={businesses}
        activeBusinessId={activeId}
      />
    </PageShell>
  );
}
