import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { PageHeader, PageShell, Section } from "@/components/app/page-placeholder";
import { ScheduleManager } from "@/components/app/schedule-manager";
import { Button } from "@/components/ui/button";
import { getBusinessSwitcherData, getDbUser } from "@/lib/businesses";
import { cloudhikeConfig } from "@/lib/jobs/runner";
import { listSchedules } from "@/lib/jobs/scheduler";
import { canUseSchedules, getPlan, PLANS } from "@/lib/plans";

export default async function SchedulesPage() {
  const user = await getDbUser();

  if (!user || !canUseSchedules(getPlan(user))) {
    return (
      <PageShell>
        <PageHeader title="Schedules" />
        <Section className="flex max-w-xl flex-col items-start gap-3 p-6">
          <LockKeyhole className="size-5 text-primary" />
          <h2 className="font-medium">Automatic searches are available on Pro</h2>
          <p className="text-sm text-muted-foreground">Choose when your agent searches and find the results in Leads.</p>
          <Button nativeButton={false} render={<Link href="/billing" />}>Upgrade</Button>
        </Section>
      </PageShell>
    );
  }

  const [schedules, { businesses, activeId }] = await Promise.all([listSchedules(user.id), getBusinessSwitcherData(user.id)]);
  return (
    <PageShell>
      <ScheduleManager schedules={schedules} businesses={businesses} activeBusinessId={activeId}
        dailyLimit={PLANS.pro.runsPerDay} activeLimit={PLANS.pro.activeSchedules}
        localOnly={process.env.NODE_ENV !== "production" && !cloudhikeConfig()} />
    </PageShell>
  );
}
