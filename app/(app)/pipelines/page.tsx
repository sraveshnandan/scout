import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { PageHeader, PageShell, Section } from "@/components/app/page-placeholder";
import { PipelineManager } from "@/components/app/pipeline-manager";
import { getBusinessSwitcherData, getDbUser } from "@/lib/businesses";
import { getPipelinesAction } from "@/app/actions/pipelines";

export const dynamic = "force-dynamic";

export default async function PipelinesPage() {
  await cookies();
  const user = await getDbUser();
  if (!user) redirect("/sign-in");

  const { activeId } = await getBusinessSwitcherData(user.id);
  const { pipelines } = activeId ? await getPipelinesAction(activeId) : { pipelines: [] };

  return (
    <PageShell>
      <PageHeader
        title="Pipelines"
        description="Set up automated trigger workflows to qualify, alert, and execute personalized outreach to buyers."
      />
      <Section>
        <div className="p-6">
          {activeId ? (
            <PipelineManager businessId={activeId} initialPipelines={pipelines} />
          ) : (
            <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
              Please select or create a business profile first.
            </div>
          )}
        </div>
      </Section>
    </PageShell>
  );
}
