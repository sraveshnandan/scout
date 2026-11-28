import Link from "next/link";
import { notFound } from "next/navigation";
import { LeadsList } from "@/components/app/leads-list";
import { EmptyState, PageHeader, PageShell, Section } from "@/components/app/page-placeholder";
import { Badge } from "@/components/ui/badge";
import { getDbUser } from "@/lib/businesses";
import { getOwnedBusiness, getRunForUser, listLeadsForRun } from "@/lib/leads";

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, getDbUser()]);
  const run = user && await getRunForUser(user.id, id);
  if (!run || !user) notFound();
  const [business, leads] = await Promise.all([getOwnedBusiness(user.id, run.businessId), listLeadsForRun(user.id, id)]);

  return (
    <PageShell>
      <PageHeader title={run.mode === "deep" ? "Deep search" : "Quick search"} description={business?.name}>
        <Link href="/leads" className="text-sm text-primary underline underline-offset-2">Back to leads</Link>
      </PageHeader>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="outline" className="capitalize">{run.status}</Badge>
        {run.trigger === "schedule" && <Badge variant="secondary">Scheduled</Badge>}
        <time className="text-muted-foreground" dateTime={run.createdAt}>{new Date(run.createdAt).toUTCString()}</time>
      </div>
      {run.error && <p className="text-sm text-destructive">{run.error}</p>}
      {run.notice && <p className="text-sm text-muted-foreground">{run.notice}</p>}
      <Section title="Search results">
        {leads.length ? <LeadsList leads={leads} /> : <EmptyState message="No leads from this search yet." />}
      </Section>
    </PageShell>
  );
}
