import Link from "next/link";
import { PageHeader, PageShell, Section } from "@/components/app/page-placeholder";
import { LeadsPageGenerate } from "@/components/app/generate-leads-menu";
import { LeadsTableEmpty } from "@/components/app/leads-table-empty";
import { LeadsList } from "@/components/app/leads-list";
import { Badge } from "@/components/ui/badge";
import { getBusinessSwitcherData, getDbUser } from "@/lib/businesses";
import { getLatestRun, listBusinessRuns, listLeads } from "@/lib/leads";
import { getPlan } from "@/lib/plans";

export const dynamic = "force-dynamic";

export default async function LeadsPage() {
  const dbUser = await getDbUser();
  const { activeId } = dbUser ? await getBusinessSwitcherData(dbUser.id) : { activeId: null };
  const [rows, latest, runs] = activeId && dbUser ? await Promise.all([
    listLeads(activeId),
    getLatestRun(activeId),
    listBusinessRuns(dbUser.id, activeId),
  ]) : [[], null, []];
  const capped = dbUser && getPlan(dbUser) === "free" && latest?.status === "succeeded"
    && latest.leadCap !== null && latest.leadsFound >= latest.leadCap;

  return (
    <PageShell>
      <PageHeader title="Leads" description="Every lead your agent found, scored by fit. Open one to copy a draft and post it yourself.">
        {activeId && <LeadsPageGenerate />}
      </PageHeader>
      <Section>
        {rows.length ? <LeadsList leads={rows} businessId={activeId ?? undefined} /> : <LeadsTableEmpty />}
        {capped && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-sm">
            <span>Showing {latest.leadCap} leads from your latest search, the Free plan limit.</span>
            <Link href="/billing" className="font-medium text-primary underline underline-offset-2">Upgrade for unlimited</Link>
          </div>
        )}
      </Section>
      {runs.length > 0 && (
        <Section title="Search history">
          <ul className="divide-y">
            {runs.map((run) => (
              <li key={run.id}>
                <Link href={`/leads/runs/${run.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm hover:bg-muted/50">
                  <span className="flex flex-wrap items-center gap-2">
                    {run.mode === "deep" ? "Deep search" : "Quick search"}
                    {run.trigger === "schedule" && <Badge variant="secondary">Scheduled</Badge>}
                  </span>
                  <span className="text-muted-foreground">
                    <span className="capitalize">{run.status}</span> · {run.leadsFound} {run.leadsFound === 1 ? "lead" : "leads"}
                    {" · "}<time dateTime={run.createdAt.toISOString()}>{run.createdAt.toISOString().slice(0, 10)}</time>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </PageShell>
  );
}
