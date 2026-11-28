import { and, eq, inArray } from "drizzle-orm";
import { db, leadRuns } from "@/db";
import { verifyCloudhikeSignature } from "@/lib/jobs/runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type FinishedJob = {
  id?: string;
  status?: "queued" | "running" | "succeeded" | "failed" | "cancelled";
  error?: string | null;
  response?: { status?: number; body?: unknown } | null;
};

/**
 * CloudHike posts the finished job here. The agent normally finalizes the run itself; this only
 * repairs runs left non-final (e.g. the job timed out or the worker was cancelled).
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!verifyCloudhikeSignature(raw, request.headers.get("x-cloudhike-signature"))) {
    return Response.json({ error: "bad signature" }, { status: 401 });
  }

  let job: FinishedJob;
  try {
    job = JSON.parse(raw) as FinishedJob;
  } catch {
    return Response.json({ error: "invalid JSON" }, { status: 400 });
  }
  const jobRunId = job.id ?? request.headers.get("x-cloudhike-run-id");
  if (!jobRunId || !job.status || job.status === "queued" || job.status === "running") return Response.json({ ok: true });

  const succeeded = job.status === "succeeded";
  await db
    .update(leadRuns)
    .set(
      succeeded
        ? { status: "succeeded", progress: 100, thinking: null, finishedAt: new Date() }
        : {
            status: "failed",
            thinking: null,
            currentStep: "Failed",
            error: job.error || (job.status === "cancelled" ? "The background job was cancelled." : "The background job failed."),
            finishedAt: new Date(),
          }
    )
    .where(and(eq(leadRuns.jobRunId, jobRunId), inArray(leadRuns.status, ["queued", "running"])));

  return Response.json({ ok: true });
}
