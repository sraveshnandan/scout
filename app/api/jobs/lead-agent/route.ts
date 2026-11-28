import { runLeadAgent } from "@/lib/ai/lead-agent";
import { uuidRe } from "@/lib/leads";
import { verifyCloudhikeSignature } from "@/lib/jobs/runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Called by CloudHike Jobs (production only). Delivery is at-least-once, so runLeadAgent only
 * claims a "queued" run — a duplicate call for a running/finished run is skipped.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!verifyCloudhikeSignature(raw, request.headers.get("x-cloudhike-signature"))) {
    return Response.json({ error: "bad signature" }, { status: 401 });
  }

  let runId: unknown;
  try {
    runId = (JSON.parse(raw) as { runId?: unknown }).runId;
  } catch {}
  if (typeof runId !== "string" || !uuidRe.test(runId)) return Response.json({ error: "runId required" }, { status: 400 });

  const result = await runLeadAgent(runId);
  return Response.json({ leadsFound: result.leadsFound, status: result.status, ...(result.error ? { error: result.error } : {}) });
}
