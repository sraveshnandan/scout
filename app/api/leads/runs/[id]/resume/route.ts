import { eq } from "drizzle-orm";
import { db, leadRuns } from "@/db";
import { getDbUser } from "@/lib/businesses";
import { getOwnedRunRow } from "@/lib/leads";

export const dynamic = "force-dynamic";

/** POST → the user handled the login / CAPTCHA / verification; the paused computer agent continues. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getDbUser();
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  const run = await getOwnedRunRow(user.id, (await params).id);
  if (!run) return Response.json({ error: "Run not found." }, { status: 404 });
  if (run.status !== "running") return Response.json({ ok: true, status: run.status });
  await db.update(leadRuns).set({ needsHuman: false }).where(eq(leadRuns.id, run.id));
  return Response.json({ ok: true });
}
