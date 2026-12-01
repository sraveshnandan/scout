import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type {
  ChatCompletionCreateParamsNonStreaming,
  ChatCompletionMessageParam,
} from "openai/resources/chat/completions";
import {
  businesses,
  db,
  leadRuns,
  leads,
  type Business,
  type LeadDrafts,
  type LeadPlatform,
  type LeadQuery,
  type LeadRun,
} from "@/db";
import { dispatchLeadAlert } from "@/lib/alerts/webhook";
import { dispatchPipelineActions } from "@/lib/pipelines/dispatcher";
import { fetchSubredditRules, extractSubredditFromUrl } from "@/lib/ai/tools/subreddit-rules";
import { deAnonymizeLead, buildDeanonTrail } from "@/lib/ai/enrichment";
import { gemini, geminiConfig } from "@/lib/ai/gemini";
import { geminiJson } from "@/lib/ai/gemini";
import {
  SEARCH_TOOLS,
  cleanDomain,
  createToolContext,
  fetchPageTool,
  findEmail,
  runSearchTool,
  type SourceResult,
  type ToolArgs,
} from "@/lib/ai/tools";
import { clip, hostOf, isLoginWalled, limiter } from "@/lib/ai/tools/shared";
import {
  HOT_SCORE,
  MAX_LEAD_AGE_DAYS,
  MIN_INTENT,
  RUN_BUDGET_MS,
  recencyRule,
  businessBrief,
  createReporter,
  normalizeUrl,
  safeUrl,
  toPercent,
  words,
  type Reporter,
} from "@/lib/ai/lead-common";
import { releaseComputer, runDeepSearch } from "@/lib/ai/computer-agent";
import { freeCapNotice, PRO_MAX_LEADS_PER_RUN } from "@/lib/plans";

/* ---------- Limits ---------- */

const MAX_PARALLEL_FETCHES = 5;
const MAX_SEARCH_TURNS = 8;
const DAY_MS = 86_400_000;

/** Soft deadlines (ms since start) per phase; the hard stop aborts everything at ~4 minutes. */
const BUDGET = { search: 100_000, enrich: 120_000, qualify: 185_000, email: 205_000, drafts: 228_000, hard: 240_000 };
/** Deep runs: the web phase is capped at ~90 s; the cloud computer gets the rest of the run budget. */
const DEEP_WEB_BUDGET = { search: 38_000, enrich: 46_000, qualify: 68_000, email: 76_000, drafts: 86_000, hard: 90_000 };
type Budget = typeof BUDGET;

const PLATFORM_PRIORITY: Record<LeadPlatform, number> = {
  reddit: 0,
  hackernews: 1,
  bluesky: 2,
  github: 3,
  x: 4,
  linkedin: 4,
  instagram: 4,
  facebook: 4,
  web: 5,
};

const PLATFORM_LABEL: Record<string, string> = {
  reddit_search: "Reddit",
  hn_search: "Hacker News",
  bluesky_search: "Bluesky",
  github_search: "GitHub",
  web_search: "the web",
};

/* ---------- Schemas (model output) ---------- */

const score = z.coerce.number().catch(0).transform((n) => Math.max(0, Math.min(100, Math.round(n))));
const optStr = z
  .unknown()
  .optional()
  .transform((v) => (typeof v === "string" && v.trim() && !/^(null|unknown|n\/a)$/i.test(v.trim()) ? v.trim() : null));

const planSchema = z.object({
  queries: z
    .array(
      z.object({
        query: z.string().trim().min(2).max(200),
        platform: z.enum(["reddit", "hackernews", "bluesky", "github", "web"]).catch("web"),
        site: optStr,
      })
    )
    .min(3),
});

const qualifyItemSchema = z.object({
  index: z.coerce.number().int(),
  isLead: z.unknown().optional().transform((v) => v === true || v === "true"),
  intentScore: score,
  fitScore: score,
  reason: z.string().trim().min(1).transform((s) => clip(s, 240)),
  personName: optStr,
  username: optStr,
  profileUrl: optStr,
  role: optStr,
  company: optStr,
  companyDomain: optStr,
  location: optStr,
  postExcerpt: optStr,
  postedAt: optStr,
});
const qualifyBatchSchema = z.object({ results: z.array(z.unknown()) });

const draftItemSchema = z.object({
  index: z.coerce.number().int(),
  replyComment: z.string().trim().min(1),
  directMessage: z.string().trim().min(1),
  coldEmail: z
    .object({ subject: z.string().trim().min(1), body: z.string().trim().min(1) })
    .nullish()
    .catch(null),
});
const draftBatchSchema = z.object({ drafts: z.array(z.unknown()) });

/* ---------- Helpers ---------- */

type Candidate = SourceResult & { key: string };

type SavedLead = {
  id: string;
  candidate: Candidate;
  personName: string | null;
  username: string | null;
  role: string | null;
  company: string | null;
  companyDomain: string | null;
  reason: string;
  score: number;
  email: string | null;
  deanonTrail?: string | null;
};

function parseDate(v?: string | null) {
  if (!v) return null;
  const t = Date.parse(v);
  return Number.isNaN(t) || t > Date.now() + DAY_MS ? null : new Date(t);
}

/** Deterministic plan used when the model's plan is unavailable. */
function fallbackPlan(b: Business): LeadQuery[] {
  const pains = b.idealCustomerProfile?.painPoints ?? [];
  const out: LeadQuery[] = [];
  b.keywords.slice(0, 4).forEach((k) => out.push({ query: k, platform: "reddit" }));
  pains.slice(0, 2).forEach((p) => out.push({ query: p, platform: "reddit" }));
  b.keywords.slice(0, 2).forEach((k) => out.push({ query: k, platform: "hackernews" }));
  b.competitors.slice(0, 2).forEach((c) => out.push({ query: `alternative to ${c}`, platform: "web" }));
  b.keywords.slice(0, 2).forEach((k) => out.push({ query: k, platform: "bluesky" }));
  if (!out.length) out.push({ query: `recommend a tool for ${b.industry || b.name}`, platform: "reddit" });
  return out.slice(0, 12);
}

const PLAN_TOOL: Record<LeadQuery["platform"], string> = {
  reddit: "reddit_search",
  hackernews: "hn_search",
  bluesky: "bluesky_search",
  github: "github_search",
  web: "web_search",
};

function friendlyError(err: unknown) {
  const e = err as { status?: number; message?: string; name?: string };
  if (e?.status === 401) return "The AI provider rejected the API key.";
  if (e?.status === 429) return "The AI provider is rate-limiting requests. Please try again in a minute.";
  if (typeof e?.status === "number" && e.status >= 500) return "The AI provider is having issues. Please try again.";
  if (/GEMINI_API_KEY/.test(e?.message ?? "")) return "The AI agent is not configured (GEMINI_API_KEY missing).";
  return clip(e?.message || "Lead generation failed unexpectedly.", 300);
}

/* ---------- Main ---------- */

export type LeadAgentResult = { status: "succeeded" | "failed" | "skipped"; leadsFound: number; error?: string };

/**
 * Runs the lead agent for a queued run. Safe to call more than once for the same run
 * (CloudHike delivery is at-least-once): only a "queued" run is claimed.
 * Always leaves the run as succeeded or failed.
 */
export async function runLeadAgent(runId: string): Promise<LeadAgentResult> {
  const [claimed] = await db
    .update(leadRuns)
    .set({ status: "running", startedAt: new Date(), progress: 1, currentStep: "Starting agent", thinking: "Warming up…", error: null })
    .where(and(eq(leadRuns.id, runId), eq(leadRuns.status, "queued")))
    .returning();

  if (!claimed) {
    const [existing] = await db.select({ leadsFound: leadRuns.leadsFound }).from(leadRuns).where(eq(leadRuns.id, runId)).limit(1);
    return { status: "skipped", leadsFound: existing?.leadsFound ?? 0 };
  }

  const deep = claimed.mode === "deep";
  const leadCap = claimed.leadCap ?? PRO_MAX_LEADS_PER_RUN;
  const deadline = Date.now() + RUN_BUDGET_MS;
  const { state, phase, report, flush } = createReporter(runId);
  const hardStop = AbortSignal.timeout(deep ? DEEP_WEB_BUDGET.hard : BUDGET.hard);
  let computerUserId: number | null = null;

  try {
    const [business] = await db.select().from(businesses).where(eq(businesses.id, claimed.businessId)).limit(1);
    if (!business) throw new Error("This business no longer exists.");
    geminiConfig(); // throws early if the key is missing

    let notice = claimed.notice;
    if (!deep) {
      await agentPipeline(claimed, business, { report, state, signal: hardStop, leadCap, budget: BUDGET });
    } else {
      /* Phase 1 — public web (≤ ~90 s), mapped to 0-30 % progress. */
      phase.map = (p) => p * 0.3;
      phase.step = "Searching the public web…";
      let webError: unknown = null;
      try {
        await agentPipeline(claimed, business, { report, state, signal: hardStop, leadCap, budget: DEEP_WEB_BUDGET });
      } catch (err) {
        // Hitting the 90 s cap is expected — keep what was saved and move on.
        if (!hardStop.aborted) {
          webError = err;
          console.warn("[lead-agent] deep run: web phase failed, continuing with the computer:", (err as Error).message);
        }
      }

      /* Phase 2 — cloud computer with the remaining time (30-99 %). */
      phase.map = (p) => p;
      phase.step = null;
      if (state.leadsFound < leadCap) {
        const deepResult = await runDeepSearch(runId, { business, reporter: { state, phase, report, flush }, deadline, leadCap });
        if (deepResult.computerUsed) computerUserId = business.userId;
        notice = deepResult.notice ?? notice;
        if (!state.leadsFound) {
          if (deepResult.error) throw deepResult.error;
          if (webError && !deepResult.computerUsed) throw webError;
        }
      }
    }

    if (claimed.leadCap !== null && state.leadsFound >= leadCap) {
      notice = [notice, freeCapNotice(leadCap)].filter(Boolean).join(" ");
    }
    await flush();
    await db
      .update(leadRuns)
      .set({
        status: "succeeded",
        progress: 100,
        currentStep: state.leadsFound ? `Done — ${state.leadsFound} lead${state.leadsFound === 1 ? "" : "s"} found` : "Done — no strong leads this time",
        thinking: null,
        needsHuman: false,
        notice,
        leadsFound: state.leadsFound,
        hotLeads: state.hotLeads,
        emailsFound: state.emailsFound,
        finishedAt: new Date(),
      })
      .where(and(eq(leadRuns.id, runId), eq(leadRuns.status, "running")));
    return { status: "succeeded", leadsFound: state.leadsFound };
  } catch (err) {
    console.error("[lead-agent] run failed:", err);
    const error = friendlyError(err);
    await flush();
    await db
      .update(leadRuns)
      .set({
        status: "failed",
        error,
        thinking: null,
        needsHuman: false,
        currentStep: "Failed",
        leadsFound: state.leadsFound,
        hotLeads: state.hotLeads,
        emailsFound: state.emailsFound,
        finishedAt: new Date(),
      })
      .where(eq(leadRuns.id, runId))
      .catch((e) => console.error("[lead-agent] could not mark run failed:", e));
    return { status: "failed", leadsFound: state.leadsFound, error };
  } finally {
    // Stop the computer to save credits (unless the user is watching it on the Connect page).
    if (computerUserId != null) await releaseComputer(computerUserId);
  }
}

type PipelineCtx = {
  report: Reporter["report"];
  state: Reporter["state"];
  signal: AbortSignal;
  budget: Budget;
  leadCap: number;
};

async function agentPipeline(run: LeadRun, business: Business, { report, state, signal, budget, leadCap }: PipelineCtx) {
  const started = Date.now();
  const elapsed = () => Date.now() - started;
  const before = (phase: keyof Budget) => elapsed() < budget[phase] && !signal.aborted;
  const tools = createToolContext(signal, 12);
  const brief = businessBrief(business);
  const candidateTarget = Math.max(30, leadCap * 3);
  const ownHost = hostOf(business.website);
  const competitorSlugs = business.competitors
    .map((c) => c.toLowerCase().replace(/[^a-z0-9]/g, ""))
    .filter((s) => s.length >= 4);

  // Leads we already have for this business (earlier runs) — never re-qualify them.
  const existing = await db
    .select({ postUrl: leads.postUrl, profileUrl: leads.profileUrl })
    .from(leads)
    .where(eq(leads.businessId, business.id));
  const seenPosts = new Set(existing.map((l) => normalizeUrl(l.postUrl)));
  const seenProfiles = new Set(existing.map((l) => l.profileUrl).filter(Boolean).map((u) => normalizeUrl(u!)));

  /* 1. Plan queries ------------------------------------------------------------------------- */
  await report({ step: "Planning search queries", thinking: `Thinking about where people who need ${business.name} hang out…`, progress: 3 });

  let plan: LeadQuery[] = [];
  let geminiError: unknown = null;
  try {
    const result = await geminiJson(
      planSchema,
      `You plan lead searches for a business. Write 8-12 short search queries that real potential buyers would type or post, covering:
- pain-point complaints in first person ("our cold emails keep bouncing")
- "alternative to <competitor>" / "<competitor> too expensive"
- recommendation requests ("recommend a tool for …", "what do you use for …")
- hiring signals that imply the need (e.g. "hiring SDR" for a sales tool)
Platforms in priority order: reddit (most queries), hackernews, bluesky, then web. Use github only for developer tools. For web queries you may set "site" to one of: x.com, linkedin.com/posts, quora.com, indiehackers.com, producthunt.com, g2.com, capterra.com.
Queries must be 2-8 words, no quotes or boolean operators, no hashtags.
Reply with ONLY JSON: {"queries":[{"query":string,"platform":"reddit"|"hackernews"|"bluesky"|"github"|"web","site":string|null}]}`,
      brief,
      { signal, maxTokens: 4_000 }
    );
    if (result) plan = result.queries.slice(0, 12).map((q) => ({ query: q.query, platform: q.platform, site: q.site }));
  } catch (err) {
    if (signal.aborted) throw err;
    geminiError = err;
    console.warn("[lead-agent] planning failed, using fallback plan:", (err as Error).message);
  }
  if (plan.length < 3) plan = fallbackPlan(business);
  plan.sort((a, b) => PLATFORM_PRIORITY[a.platform] - PLATFORM_PRIORITY[b.platform]);

  const sources = new Set<string>();
  await report({ queries: plan, progress: 8, thinking: `Planned ${plan.length} searches, starting with Reddit` });

  /* 2. Search (tool-calling loop) ----------------------------------------------------------- */
  const pool = new Map<string, Candidate>();
  const executed = new Set<string>();

  const addResults = (results: SourceResult[]) => {
    let added = 0;
    for (const r of results) {
      const key = normalizeUrl(r.url);
      if (!key || pool.has(key)) continue;
      pool.set(key, { ...r, key });
      added++;
    }
    return added;
  };

  const runTool = async (name: string, args: ToolArgs) => {
    if (PLATFORM_LABEL[name]) sources.add(PLATFORM_LABEL[name] === "the web" ? "web" : PLATFORM_LABEL[name]);
    executed.add(`${name}:${String(args.query ?? "").toLowerCase().trim()}`);
    const results = await runSearchTool(tools, name, args);
    if (name === "fetch_page") {
      const page = results[0];
      const hit = page && pool.get(normalizeUrl(String(args.url)));
      if (hit && page.text.length > hit.text.length) {
        hit.text = clip(page.text, 4000);
        hit.author ??= page.author;
        hit.postedAt ??= page.postedAt;
      }
    } else {
      addResults(results);
    }
    return results;
  };

  const describe = (name: string, args: ToolArgs) =>
    name === "fetch_page"
      ? `Reading ${hostOf(String(args.url))} thread…`
      : name === "reddit_search" && args.subreddit
        ? `Searching r/${args.subreddit} for "${args.query}"…`
        : `Searching ${PLATFORM_LABEL[name] ?? "the web"} for "${args.query}"…`;

  await report({ step: "Searching Reddit, Hacker News, Bluesky and the web", progress: 10 });

  let searchCompleted = false;
  try {
    await searchLoop();
    searchCompleted = true;
  } catch (err) {
    if (signal.aborted) throw err;
    geminiError ??= err;
    console.warn("[lead-agent] search loop stopped early:", (err as Error).message);
  }

  async function searchLoop() {
    const { model, temperature } = geminiConfig();
    const messages: ChatCompletionMessageParam[] = [
      {
        role: "system",
        content: `You are RadarOps, a lead-search agent. Your job right now is ONLY to gather candidate posts where a real person may need the business below. Do not qualify or reply.
Rules:
- Run the planned queries with the search tools. Call several tools in parallel per turn.
- Priority: reddit_search → hn_search → bluesky_search → web_search (web search budget is small: ~12 per run).
- Only posts from the last ${MAX_LEAD_AGE_DAYS} days matter: use timeframe "month" (or "week") on reddit_search, and add words like "${new Date().getFullYear()}" to web queries when it helps find fresh posts.
- If a query returns nothing useful, try a shorter or rephrased version, or a relevant subreddit.
- Use fetch_page only for a few promising threads whose snippet is too short to judge (never linkedin/instagram/x).
- Before each set of tool calls, write ONE short present-tense sentence (max 15 words) saying what you are doing, e.g. "Checking r/SaaS for founders tired of manual prospecting".
- Call finish_search when you have about ${candidateTarget} candidates or have covered the plan.
Public data only: never log in anywhere and never post anything.`,
      },
      {
        role: "user",
        content: `${brief}\n\nPlanned queries:\n${plan.map((q, i) => `${i + 1}. [${q.platform}${q.site ? ` site:${q.site}` : ""}] ${q.query}`).join("\n")}`,
      },
    ];

    for (let turn = 0; turn < MAX_SEARCH_TURNS && before("search") && pool.size < candidateTarget; turn++) {
      const params: ChatCompletionCreateParamsNonStreaming = {
        model,
        messages,
        tools: SEARCH_TOOLS,
        tool_choice: "auto",
        max_tokens: 4_000,
        temperature,
      };
      const res = await gemini().chat.completions.create(params, { signal });
      const message = res.choices[0]?.message;
      if (!message) break;

      const calls = (message.tool_calls ?? []).filter((c) => c.type === "function");
      if (!calls.length || calls.some((c) => c.function.name === "finish_search")) break;
      messages.push(message as ChatCompletionMessageParam);

      const note = message.content?.trim().split("\n")[0];
      const parsed = calls.map((c) => {
        let args: ToolArgs = {};
        try {
          args = JSON.parse(c.function.arguments || "{}");
        } catch {}
        return { call: c, args };
      });
      await report({
        thinking: note || describe(parsed[0].call.function.name, parsed[0].args),
        sources: [...sources],
        progress: 10 + (elapsed() / budget.search) * 32,
      });

      const results = await Promise.all(
        parsed.map(async ({ call, args }) => {
          const found = await runTool(call.function.name, args);
          await report({ thinking: describe(call.function.name, args), sources: [...sources] });
          const content =
            call.function.name === "fetch_page"
              ? JSON.stringify(found[0] ? { title: found[0].title, text: clip(found[0].text, 3000) } : { error: "Could not read page" })
              : JSON.stringify(
                  found.slice(0, 12).map((r) => ({
                    url: r.url,
                    title: clip(r.title, 120),
                    snippet: clip(r.text.replace(/\s+/g, " "), 220),
                    postedAt: r.postedAt?.slice(0, 10),
                  }))
                );
          return { role: "tool" as const, tool_call_id: call.id, content: found.length || call.function.name === "fetch_page" ? content : "[] (no results)" };
        })
      );
      messages.push(...results);
      await report({ thinking: `${pool.size} candidate posts collected so far`, progress: 10 + (elapsed() / budget.search) * 32 });
    }
  }

  // Deterministic fallback: run planned queries the model skipped, if the pool is thin.
  if (pool.size < Math.min(30, candidateTarget) && before("search")) {
    const pending = plan.filter((q) => !executed.has(`${PLAN_TOOL[q.platform]}:${q.query.toLowerCase().trim()}`));
    await Promise.all(
      pending.map(async (q) => {
        if (!before("search")) return;
        const name = PLAN_TOOL[q.platform];
        await report({ thinking: describe(name, { query: q.query }), sources: [...sources] });
        await runTool(name, { query: q.query, site: q.site ?? undefined });
      })
    );
  }
  await report({ sources: [...sources], progress: 42, thinking: `Found ${pool.size} posts — filtering out noise` });

  /* 3. Pre-filter + enrich ------------------------------------------------------------------ */
  // Leads must be from the last month.
  const windowStart = Date.now() - MAX_LEAD_AGE_DAYS * DAY_MS;
  const recent = Date.now() - 7 * DAY_MS;
  const candidates = [...pool.values()]
    .filter((c) => {
      if (seenPosts.has(c.key)) return false;
      const host = hostOf(c.url);
      if (ownHost && (host === ownHost || host.endsWith(`.${ownHost}`))) return false; // own posts
      if (competitorSlugs.some((s) => host.replace(/[^a-z0-9]/g, "").includes(s))) return false; // competitor marketing
      const posted = parseDate(c.postedAt);
      if (posted && posted.getTime() < windowStart) return false;
      return (c.title + c.text).trim().length > 20;
    })
    .sort((a, b) => {
      const ra = (parseDate(a.postedAt)?.getTime() ?? 0) >= recent ? 0 : 1;
      const rb = (parseDate(b.postedAt)?.getTime() ?? 0) >= recent ? 0 : 1;
      return ra - rb || PLATFORM_PRIORITY[a.platform] - PLATFORM_PRIORITY[b.platform];
    })
    .slice(0, candidateTarget);

  /* 4. Qualify (batches) + save immediately ------------------------------------------------- */
  await report({ step: "Qualifying leads", progress: 46, thinking: `Checking ${candidates.length} posts for real buying intent` });

  const saved: SavedLead[] = [];
  // Reserve slots before awaiting inserts. A conflict releases its slot for the next batch.
  let reserved = 0;
  let qualifyOk = 0;
  let checked = 0;
  let extraPages = 0;
  const fetchLimit = limiter(MAX_PARALLEL_FETCHES);

  const qualifySystem = `You qualify sales leads for the business below from public posts. For EACH post decide if its author is a real potential buyer.
Reject (isLead=false): posts by the business itself, competitor or vendor marketing, spam/self-promotion, link roundups, job seekers or people offering services, posts older than ${MAX_LEAD_AGE_DAYS} days, and posts with no clear need.
${recencyRule()}
Prefer the most recent posts where the author clearly needs a solution like this.
intentScore (0-100, e.g. 85 — NOT 0-10): how clearly the author is looking for / about to buy a solution. fitScore (0-100): how well they match the target audience and buyer roles.
reason: ONE sentence on why they are (or aren't) a lead, quoting their need.
Only fill personName, role, company, companyDomain, location when stated in the post or author name — never guess. companyDomain is a bare domain like "acme.com".
postExcerpt: the most relevant quote from the post, max 300 chars.
Reply with ONLY JSON: {"results":[{"index":number,"isLead":boolean,"intentScore":number,"fitScore":number,"reason":string,"personName":string|null,"username":string|null,"profileUrl":string|null,"role":string|null,"company":string|null,"companyDomain":string|null,"location":string|null,"postExcerpt":string|null,"postedAt":string|null}]}

${brief}`;

  async function qualify(batch: Candidate[]) {
    await Promise.all(batch.map((candidate) => fetchLimit(async () => {
      if (!before("enrich") || extraPages >= 10 || candidate.platform !== "web"
        || candidate.text.length >= 400 || isLoginWalled(candidate.url)) return;
      extraPages++;
      const [page] = await fetchPageTool(tools, candidate.url);
      if (page && page.text.length > candidate.text.length) {
        candidate.text = clip(page.text, 4000);
        candidate.author ??= page.author;
        candidate.postedAt ??= page.postedAt;
      }
    })));
    if (!before("qualify")) return;
    await report({ thinking: `Reading ${hostOf(batch[0].url)} post: "${clip(batch[0].title, 60)}"…` });

    const user = batch
      .map((c, i) =>
        JSON.stringify({
          index: i,
          platform: c.platform,
          url: c.url,
          title: clip(c.title, 200),
          author: c.author ?? null,
          postedAt: c.postedAt ?? null,
          text: clip(c.text, 1800),
        })
      )
      .join("\n");

    let result: z.infer<typeof qualifyBatchSchema> | null = null;
    try {
      result = await geminiJson(qualifyBatchSchema, qualifySystem, `Posts:\n${user}`, { signal, maxTokens: 6_000 });
    } catch (err) {
      if (signal.aborted) return;
      geminiError ??= err;
      console.warn("[lead-agent] qualify batch failed:", (err as Error).message);
    }
    checked += batch.length;
    if (!result) return;
    qualifyOk++;

    for (const raw of result.results) {
      if (reserved >= leadCap) break;
      const item = qualifyItemSchema.safeParse(raw);
      if (!item.success) continue;
      const q = toPercent(item.data);
      const c = batch[q.index];
      if (!c || !q.isLead || q.intentScore < MIN_INTENT) continue;

      const postedAt = parseDate(c.postedAt) ?? parseDate(q.postedAt);
      if (postedAt && postedAt.getTime() < windowStart) continue;
      const profileUrl = safeUrl(c.authorUrl) ?? safeUrl(q.profileUrl);
      const profileKey = profileUrl ? normalizeUrl(profileUrl) : null;
      if (seenPosts.has(c.key) || (profileKey && seenProfiles.has(profileKey))) continue;
      seenPosts.add(c.key);
      if (profileKey) seenProfiles.add(profileKey);

      reserved++;
      const companyDomain = cleanDomain(q.companyDomain);
      const total = Math.round(q.intentScore * 0.6 + q.fitScore * 0.4);
      const [row] = await db
        .insert(leads)
        .values({
          businessId: business.id,
          runId: run.id,
          platform: c.platform,
          personName: q.personName,
          username: c.author ?? q.username,
          profileUrl,
          role: q.role,
          company: q.company,
          companyDomain: companyDomain && companyDomain !== ownHost ? companyDomain : null,
          location: q.location,
          postUrl: c.url,
          postExcerpt: clip(q.postExcerpt ?? c.text.replace(/\s+/g, " "), 300),
          postedAt,
          intentScore: q.intentScore,
          fitScore: q.fitScore,
          score: total,
          reason: q.reason,
          source: "web",
        })
        .onConflictDoNothing()
        .returning({ id: leads.id });
      if (!row) {
        reserved--;
        continue;
      }

      saved.push({
        id: row.id,
        candidate: c,
        personName: q.personName,
        username: c.author ?? q.username,
        role: q.role,
        company: q.company,
        companyDomain: companyDomain && companyDomain !== ownHost ? companyDomain : null,
        reason: q.reason,
        score: total,
        email: null,
      });
      state.leadsFound = saved.length;
      if (total >= HOT_SCORE) state.hotLeads++;
      void dispatchLeadAlert(
        {
          id: row.id,
          platform: c.platform,
          personName: q.personName,
          username: c.author ?? q.username,
          profileUrl,
          role: q.role,
          company: q.company,
          companyDomain: companyDomain && companyDomain !== ownHost ? companyDomain : null,
          location: q.location,
          postUrl: c.url,
          postExcerpt: clip(q.postExcerpt ?? c.text.replace(/\s+/g, " "), 300),
          intentScore: q.intentScore,
          fitScore: q.fitScore,
          score: total,
          reason: q.reason,
          email: null,
          source: "web",
          postedAt,
        },
        business
      ).catch((err) => console.warn("[lead-agent] webhook alert dispatch failed:", err));
      await report({
        thinking: `New lead: ${q.personName ?? c.author ?? hostOf(c.url)} — ${clip(q.reason, 70)}`,
      });
    }
    await report({ progress: 46 + (checked / Math.max(1, candidates.length)) * 30 });
  }

  // Each wave sends at most one candidate per open slot, so parallel qualification never
  // pays for more candidates than it can save even if every candidate qualifies.
  for (let offset = 0; offset < candidates.length && reserved < leadCap && before("qualify");) {
    const wave = candidates.slice(offset, offset + Math.min(15, leadCap - reserved));
    const pending: Promise<void>[] = [];
    for (let i = 0; i < wave.length; i += 5) pending.push(qualify(wave.slice(i, i + 5)));
    const results = await Promise.allSettled(pending);
    const failure = results.find((result) => result.status === "rejected");
    if (failure) throw failure.reason;
    offset += wave.length;
  }

  if (!saved.length && !qualifyOk && geminiError && (candidates.length || !searchCompleted)) throw geminiError;

  /* 5. Enrich & Find emails (Phase 4: Signal-Stacking & De-Anonymization) ------------------- */
  if (saved.length) await report({ step: "Finding public emails & verifying profiles", progress: 77 });
  let emailsChecked = 0;
  await Promise.all(
    saved.map((lead) =>
      fetchLimit(async () => {
        if (!before("email")) return;
        await report({ thinking: `De-anonymizing profile and searching contact info for ${lead.personName ?? lead.username ?? lead.company ?? "this lead"}…` });
        try {
          // Phase 4: Signal-Stacking — detect bio links, GitHub profiles, and linked properties
          const enriched = await deAnonymizeLead(tools, {
            username: lead.username,
            personName: lead.personName,
            role: lead.role,
            company: lead.company,
            companyDomain: lead.companyDomain,
            email: lead.email,
            platform: lead.candidate.platform,
            publicText: `${lead.candidate.title}\n${lead.candidate.text}`,
          }).catch(() => null);

          if (enriched) {
            if (enriched.personName && !lead.personName) lead.personName = enriched.personName;
            if (enriched.role && !lead.role) lead.role = enriched.role;
            if (enriched.company && !lead.company) lead.company = enriched.company;
            if (enriched.companyDomain && !lead.companyDomain) lead.companyDomain = enriched.companyDomain;
            if (enriched.email && !lead.email) lead.email = enriched.email;
          }

          // Step 3: Match against company domain /team or Hunter.io API
          const hit = await findEmail(tools, {
            personName: lead.personName,
            companyDomain: lead.companyDomain,
            publicText: `${lead.candidate.title}\n${lead.candidate.text}`,
          });

          if (hit) {
            lead.email = hit.email;
            state.emailsFound++;
          }

          // Step 4: Construct de-anonymization trail
          lead.deanonTrail = buildDeanonTrail({
            username: lead.username,
            personName: lead.personName,
            role: lead.role,
            company: lead.company,
            companyDomain: lead.companyDomain,
            email: lead.email,
            platform: lead.candidate.platform,
          });

          // Enrich lead record in DB
          await db
            .update(leads)
            .set({
              personName: lead.personName,
              role: lead.role,
              company: lead.company,
              companyDomain: lead.companyDomain,
              ...(lead.email
                ? {
                    email: lead.email,
                    emailSource: hit ? hit.source : "post",
                    emailConfidence: hit ? hit.confidence : 85,
                  }
                : {}),
            })
            .where(eq(leads.id, lead.id));
        } catch (err) {
          if (signal.aborted) return;
          console.warn("[lead-agent] profile enrichment & email find failed:", (err as Error).message);
        }
        emailsChecked++;
        await report({ progress: 77 + (emailsChecked / saved.length) * 10 });
      })
    )
  );

  /* 6. Draft replies — 90/10 Help-First Formula (Phase 2) ----------------------------------- */
  if (!saved.length) return;
  await report({ step: "Drafting replies", progress: 88, thinking: "Writing 90% helpful, 10% product — community-safe drafts" });

  // Phase 2: Fetch subreddit rules for all Reddit leads (non-blocking, degrade gracefully)
  const subredditRuleCache = new Map<string, Awaited<ReturnType<typeof fetchSubredditRules>>>();
  const redditLeads = saved.filter((l) => l.candidate.platform === "reddit");
  await Promise.all(
    redditLeads.map(async (l) => {
      const sub = extractSubredditFromUrl(l.candidate.url);
      if (!sub || subredditRuleCache.has(sub)) return;
      subredditRuleCache.set(sub, null); // mark as in-flight to avoid duplicate fetches
      const rules = await fetchSubredditRules(sub, signal).catch(() => null);
      subredditRuleCache.set(sub, rules);
    })
  );

  const draftSystem = `You write outreach drafts for ${business.name} (${business.website}) that a human will review before posting.

## 90/10 Help-First Formula (MANDATORY)
For EVERY replyComment you must follow this two-part structure:

**Paragraph 1 (90% — Pure Help, 0% product):**
Give concrete, technically sound advice that directly solves the poster's stated problem. Do NOT mention ${business.name} or any product. Imagine you are an experienced practitioner sharing real knowledge.

**Paragraph 2 (10% — Optional soft disclosure):**
Only if highly relevant, add ONE sentence: "Full disclosure: I built ${business.name}, which automates this exact step if you want to save time. Otherwise the manual approach above works great!"
Skip this paragraph entirely if the community bans self-promotion or if the connection feels forced.

## Rules
- replyComment: max 80 words. No hype, no emoji spam.
- directMessage: max 60 words, friendly, references their specific post, ends with a low-pressure open question.
- coldEmail: ONLY when hasEmail is true — {"subject": max 8 words, "body": max 120 words, plain text, references their post, one soft CTA}. Otherwise null.
- If bansLinks is true: produce a text-only replyComment with zero URLs.
- If bansPromotion is true: skip the disclosure paragraph entirely; replyComment must be 100% helpful advice only.
- Write naturally like a peer, in the language of the post.

Reply with ONLY JSON: {"drafts":[{"index":number,"replyComment":string,"directMessage":string,"coldEmail":{"subject":string,"body":string}|null}]}

${brief}`;

  const draftBatches: SavedLead[][] = [];
  for (let i = 0; i < saved.length; i += 4) draftBatches.push(saved.slice(i, i + 4));
  let drafted = 0;
  const aiLimit = limiter(3);

  await Promise.all(
    draftBatches.map((batch) =>
      aiLimit(async () => {
        if (!before("drafts")) return;
        await report({ thinking: `Drafting a reply for ${batch[0].personName ?? batch[0].username ?? "a lead"}…` });

        const user = batch
          .map((l, i) => {
            const sub = l.candidate.platform === "reddit" ? extractSubredditFromUrl(l.candidate.url) : null;
            const rules = sub ? subredditRuleCache.get(sub) : null;
            return JSON.stringify({
              index: i,
              platform: l.candidate.platform,
              author: l.personName ?? l.username,
              role: l.role,
              company: l.company,
              hasEmail: !!l.email,
              whyLead: l.reason,
              bansLinks: rules?.bansLinks ?? false,
              bansPromotion: rules?.bansPromotion ?? false,
              post: clip(`${l.candidate.title}\n${l.candidate.text}`, 1200),
            });
          })
          .join("\n");

        let result: z.infer<typeof draftBatchSchema> | null = null;
        try {
          result = await geminiJson(draftBatchSchema, draftSystem, `Leads:\n${user}`, { signal, maxTokens: 6_000 });
        } catch (err) {
          if (signal.aborted) return;
          console.warn("[lead-agent] draft batch failed:", (err as Error).message);
        }
        for (const raw of result?.drafts ?? []) {
          const item = draftItemSchema.safeParse(raw);
          if (!item.success) continue;
          const lead = batch[item.data.index];
          if (!lead) continue;

          // Phase 2: attach community safety context to drafts
          const sub = lead.candidate.platform === "reddit" ? extractSubredditFromUrl(lead.candidate.url) : null;
          const rules = sub ? subredditRuleCache.get(sub) : null;

          const drafts: LeadDrafts = {
            replyComment: words(item.data.replyComment, 80),
            directMessage: words(item.data.directMessage, 60),
            coldEmail:
              lead.email && item.data.coldEmail
                ? { subject: clip(item.data.coldEmail.subject, 120), body: words(item.data.coldEmail.body, 160) }
                : null,
            safetyTip: rules?.safetyTip ?? null,
            bansLinks: rules?.bansLinks ?? false,
            bansPromotion: rules?.bansPromotion ?? false,
            deanonTrail: lead.deanonTrail ?? null,
          };
          await db.update(leads).set({ drafts }).where(eq(leads.id, lead.id));

          // Automated Pipeline Engine: execute active pipelines for this lead
          dispatchPipelineActions(
            {
              id: lead.id,
              businessId: business.id,
              userId: business.userId,
              personName: lead.personName,
              username: lead.username,
              platform: lead.candidate.platform,
              score: lead.score,
              intentScore: lead.score,
              fitScore: lead.score,
              reason: lead.reason,
              postUrl: lead.candidate.url,
              postExcerpt: lead.candidate.text,
              email: lead.email,
              drafts,
            },
            business
          ).catch((err) => console.warn("[lead-agent] pipeline dispatch failed:", err));
        }
        drafted += batch.length;
        await report({ progress: 88 + (drafted / saved.length) * 11 });
      })
    )
  );

  await report({ thinking: "Wrapping up…", progress: 99 });
}
