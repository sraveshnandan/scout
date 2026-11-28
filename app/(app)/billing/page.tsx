import { PageHeader, PageShell } from "@/components/app/page-placeholder";
import { PlanChangeForm } from "@/components/app/plan-change-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDbUser } from "@/lib/businesses";
import { planToggleAllowed } from "@/lib/jobs/scheduler";
import { getPlan, PLANS } from "@/lib/plans";
import { cn } from "@/lib/utils";

export default async function BillingPage() {
  const user = await getDbUser();
  const current = user ? getPlan(user) : null;
  const canChange = !!user && planToggleAllowed();

  return (
    <PageShell>
      <PageHeader title="Plans" description="Compare daily search limits and automatic scheduling." />
      <div className="grid gap-4 sm:grid-cols-2">
        {(["free", "pro"] as const).map((key) => {
          const plan = PLANS[key];
          return (
            <section key={key} className={cn("space-y-5 rounded-xl border bg-card p-5", current === key && "border-primary/60")}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-xl font-semibold">{plan.name}</h2>
                {current === key && <Badge variant="secondary">Current plan</Badge>}
              </div>
              <dl className="space-y-2 divide-y text-sm">
                <div className="flex justify-between gap-3 pb-2">
                  <dt className="text-muted-foreground">Searches per day</dt><dd>{plan.runsPerDay}</dd>
                </div>
                <div className="flex justify-between gap-3 pb-2">
                  <dt className="text-muted-foreground">Leads per search</dt><dd>{plan.leadsPerRun ?? "Unlimited"}</dd>
                </div>
                <div className="flex justify-between gap-3 pb-2">
                  <dt className="text-muted-foreground">Active schedules</dt><dd>{plan.activeSchedules || "Unavailable"}</dd>
                </div>
              </dl>
              {current !== key && (canChange
                ? <PlanChangeForm plan={key} />
                : key === "pro" && <Button disabled>Coming soon</Button>)}
            </section>
          );
        })}
      </div>
      <p className="text-sm text-muted-foreground">Daily limits reset at midnight UTC. Pro searches have a technical safety ceiling.</p>
    </PageShell>
  );
}
