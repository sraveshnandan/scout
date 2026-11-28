import { and, eq } from "drizzle-orm";
import { businesses, db } from "@/db";
import { businessInputSchema } from "@/lib/business-schema";
import { runBusinessAgent } from "@/lib/ai/business-agent";
import { geminiConfig } from "@/lib/ai/gemini";
import { getDbUser, toBusinessDetails } from "@/lib/businesses";
import type { AnalyzeEvent } from "@/lib/analyze-business";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const json = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(request: Request) {
  const user = await getDbUser();
  if (!user) return json(401, "Please sign in again.");

  try {
    geminiConfig();
  } catch {
    return json(500, "The AI agent is not configured (GEMINI_API_KEY missing).");
  }

  const body = await request.json().catch(() => null);
  const parsed = businessInputSchema.safeParse(body);
  if (!parsed.success) return json(400, parsed.error.issues[0]?.message ?? "Invalid input");
  const input = parsed.data;

  const [existing] = await db
    .select({ id: businesses.id, status: businesses.status })
    .from(businesses)
    .where(and(eq(businesses.userId, user.id), eq(businesses.website, input.website)))
    .limit(1);
  if (existing?.status === "ready") return json(409, "You've already added this website.");

  // Create (or reset a previously failed row) as "scanning".
  const [row] = existing
    ? await db
        .update(businesses)
        .set({ name: input.name, description: input.description || null, status: "scanning", error: null })
        .where(eq(businesses.id, existing.id))
        .returning({ id: businesses.id })
    : await db
        .insert(businesses)
        .values({
          userId: user.id,
          name: input.name,
          website: input.website,
          description: input.description || null,
          status: "scanning",
        })
        .returning({ id: businesses.id });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = ({ event, data }: AnalyzeEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          closed = true;
        }
      };
      // Keep proxies from closing the connection while the model is thinking.
      const ping = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`: ping\n\n`));
        } catch {
          closed = true;
        }
      }, 15_000);

      try {
        const result = await runBusinessAgent(
          { name: input.name, website: input.website, description: input.description },
          {
            signal: request.signal,
            onProgress: (p) =>
              p.type === "step"
                ? send({ event: "step", data: { index: p.index, label: p.label, detail: p.detail, url: p.url } })
                : send({
                    event: "page_crawled",
                    data: { url: p.url, title: p.title, chars: p.chars, ok: p.ok, error: p.error },
                  }),
          }
        );

        const { profile } = result;
        const [saved] = await db
          .update(businesses)
          .set({
            status: "ready",
            error: null,
            tagline: profile.tagline,
            summary: profile.summary,
            industry: profile.industry,
            productType: profile.productType,
            features: profile.features,
            pricing: profile.pricing,
            targetAudience: profile.targetAudience,
            idealCustomerProfile: profile.idealCustomerProfile,
            keywords: profile.keywords,
            competitors: profile.competitors,
            socialLinks: profile.socialLinks,
            logoUrl: profile.logoUrl,
            rawPages: result.pages,
          })
          .where(eq(businesses.id, row.id))
          .returning();

        send({
          event: "done",
          data: {
            business: { ...toBusinessDetails(saved), usedDescriptionFallback: result.usedDescriptionFallback },
          },
        });
      } catch (err) {
        const aborted = request.signal.aborted;
        const message = aborted ? "Cancelled by user" : friendlyError(err);
        if (!aborted) console.error("[api/business] analysis failed:", err);
        await db
          .update(businesses)
          .set({ status: "failed", error: message })
          .where(eq(businesses.id, row.id))
          .catch(() => {});
        send({ event: "error", data: { message, businessId: row.id } });
      } finally {
        clearInterval(ping);
        closed = true;
        try {
          controller.close();
        } catch {}
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}

function friendlyError(err: unknown) {
  const e = err as { status?: number; message?: string };
  if (e?.status === 401) return "The AI provider rejected the API key.";
  if (e?.status === 429) return "The AI provider is rate-limiting requests. Please try again in a minute.";
  if (typeof e?.status === "number" && e.status >= 500) return "The AI provider is having issues. Please try again.";
  return e?.message || "Something went wrong while analyzing the website.";
}
