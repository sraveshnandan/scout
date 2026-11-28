import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, leadRuns } from "@/db";
import { runLeadAgent } from "@/lib/ai/lead-agent";

/**
 * Background runner for lead generation.
 *  - Production with CloudHike Jobs configured → CloudHike calls /api/jobs/lead-agent (up to 5 min).
 *  - Otherwise (local dev, or CloudHike unavailable) → runs in-process with `after()`.
 */

export function cloudhikeConfig() {
  const { JOBS_API_URL, JOBS_API_KEY, APP_URL } = process.env;
  if (!JOBS_API_URL || !JOBS_API_KEY || !APP_URL) return null;
  try {
    const { protocol, hostname: host } = new URL(APP_URL);
    if ((protocol !== "http:" && protocol !== "https:") || !host) return null;
    if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]" || host === "0.0.0.0") return null;
  } catch {
    return null;
  }
  return { apiUrl: JOBS_API_URL.replace(/\/+$/, ""), apiKey: JOBS_API_KEY, appUrl: APP_URL.replace(/\/+$/, "") };
}

export async function startLeadRun(runId: string): Promise<"local" | "cloudhike"> {
  try {
    return await dispatchLeadRun(runId);
  } catch (error) {
    await db.update(leadRuns).set({
      status: "failed", currentStep: "Failed", thinking: null,
      error: "The lead agent could not start. Please try again.", finishedAt: new Date(),
    }).where(and(eq(leadRuns.id, runId), eq(leadRuns.status, "queued")));
    throw error;
  }
}

async function dispatchLeadRun(runId: string): Promise<"local" | "cloudhike"> {
  const cloud = process.env.NODE_ENV === "production" ? cloudhikeConfig() : null;

  if (cloud) {
    try {
      const res = await fetch(`${cloud.apiUrl}/runs`, {
        method: "POST",
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
        headers: { "content-type": "application/json", "x-api-key": cloud.apiKey },
        body: JSON.stringify({
          url: `${cloud.appUrl}/api/jobs/lead-agent`,
          method: "POST",
          body: { runId },
          timeoutSeconds: 300,
          // The agent is not safe to run twice in parallel; the endpoint is also idempotent.
          retries: 0,
          callbackUrl: `${cloud.appUrl}/api/jobs/webhook`,
        }),
      });
      if (!res.ok) throw new Error(`CloudHike answered ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`);
      const job = (await res.json()) as { id?: string };
      if (!job.id) throw new Error("CloudHike did not return a run id");
      await db.update(leadRuns).set({ runner: "cloudhike", jobRunId: job.id }).where(eq(leadRuns.id, runId));
      return "cloudhike";
    } catch (err) {
      console.error("[jobs] CloudHike run could not be started, falling back to the local runner:", err);
    }
  }

  await db.update(leadRuns).set({ runner: "local", jobRunId: null }).where(eq(leadRuns.id, runId));
  // Respond now; keep running the agent in this server process after the response is sent.
  after(async () => {
    try {
      await runLeadAgent(runId);
    } catch (err) {
      console.error("[jobs] local lead run crashed:", err);
      await db.update(leadRuns).set({
        status: "failed", currentStep: "Failed", error: "The lead agent stopped unexpectedly.",
        thinking: null, needsHuman: false, finishedAt: new Date(),
      }).where(and(eq(leadRuns.id, runId), eq(leadRuns.status, "running")));
    }
  });
  return "local";
}

/** Verifies `x-cloudhike-signature: t=<unix>,v1=<hex>` (HMAC-SHA256 of `${t}.${rawBody}`), max 5 minutes old. */
export function verifyCloudhikeSignature(rawBody: string, header: string | null) {
  const key = process.env.JOBS_API_KEY;
  if (!key || !header) return false;
  const parts = Object.fromEntries(
    header.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    })
  );
  const t = Number(parts.t);
  if (!Number.isFinite(t) || !t || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const v1 = String(parts.v1 ?? "");
  if (!/^[0-9a-f]{64}$/i.test(v1)) return false;
  const expected = createHmac("sha256", key).update(`${t}.${rawBody}`).digest();
  const given = Buffer.from(v1, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
