import { eq } from "drizzle-orm";
import { db, leadRuns } from "@/db";
import { getDbUser } from "@/lib/businesses";
import { getOwnedRunRow } from "@/lib/leads";

export const dynamic = "force-dynamic";

/** POST → asks the computer agent to stop; it saves what it found and finishes the run cleanly. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  const run = await getOwnedRunRow(user.id, (await params).id);
  if (!run) return Response.json({ error: "Run not found." }, { status: 404 });
  if (run.status !== "running" && run.status !== "queued") return Response.json({ ok: true, status: run.status });
  await db
    .update(leadRuns)
    .set({ stopRequested: true, needsHuman: false, thinking: "Stopping — saving what was found…" })
    .where(eq(leadRuns.id, run.id));
  return Response.json({ ok: true });
}
