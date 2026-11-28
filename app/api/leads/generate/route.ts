import { getDbUser } from "@/lib/businesses";
import { createLeadRun, getActiveRun, getOwnedBusiness } from "@/lib/leads";
import { quotaMessage } from "@/lib/plans";
import { startLeadRun } from "@/lib/jobs/runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// The local runner keeps working after the response via after(); give it the full window.
export const maxDuration = 300;

const json = (status: number, body: unknown) => Response.json(body, { status });

/**
 * POST { businessId, mode?: "quick" | "deep" } → { runId }. Returns the in-flight run instead of starting a second one.
 * "quick" = free public-web agent; "deep" = web phase + cloud computer phase (same run, counters and dedupe).
 */
export async function POST(request: Request) {
  const user = await getDbUser();
  if (!user) return json(401, { error: "Please sign in again." });

  const body = (await request.json().catch(() => null)) as { businessId?: string; mode?: string } | null;
  const mode = body?.mode === "deep" ? "deep" : "quick";
  const business = await getOwnedBusiness(user.id, body?.businessId);
  if (!business) return json(404, { error: "Business not found." });
  if (business.status !== "ready") return json(409, { error: "This business is still being analyzed." });

  const active = await getActiveRun(business.id);
  if (active) return json(200, { runId: active.id, existing: true });

  if (!process.env.GEMINI_API_KEY) {
    return json(500, { error: "The AI agent is not configured (GEMINI_API_KEY missing)." });
  }

  const result = await createLeadRun({ userId: user.id, businessId: business.id, mode, trigger: "manual" });
  if (result.kind === "active") return json(200, { runId: result.runId, existing: true });
  if (result.kind === "quota") {
    return json(429, { error: quotaMessage(result.usage), code: "QUOTA_EXCEEDED", usage: result.usage });
  }
  if (result.kind !== "created") return json(409, { error: "This business is unavailable." });

  try {
    const runner = await startLeadRun(result.runId);
    return json(202, { runId: result.runId, runner, mode });
  } catch {
    return json(503, { error: "The lead agent could not start. Please try again." });
  }
}
