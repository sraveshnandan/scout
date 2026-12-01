import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  leadRuns,
  leads,
  type Business,
  type EmailSource,
  type HumanAction,
  type LeadDrafts,
  type LeadPlatform,
  type SocialPlatform,
} from "@/db";
import { dispatchLeadAlert } from "@/lib/alerts/webhook";
import { dispatchPipelineActions } from "@/lib/pipelines/dispatcher";
import { geminiJson } from "@/lib/ai/gemini";
import { geminiLookJson, visionEnabled } from "@/lib/ai/vision";
import {
  HOT_SCORE,
  MAX_COMPUTER_TURNS,
  MAX_LEAD_AGE_DAYS,
  MIN_INTENT,
  businessBrief,
  isTooOld,
  toPercent,
  parsePostDate,
  recencyRule,
  normalizeUrl,
  safeUrl,
  words,
  type Reporter,
} from "@/lib/ai/lead-common";
import { cleanDomain, createToolContext, findEmail } from "@/lib/ai/tools";
import { clip, hostOf, limiter } from "@/lib/ai/tools/shared";
import * as computer from "@/lib/computer/client";
import { ComputerError, computersConfigured, type PageItem, type PageLink } from "@/lib/computer/client";
import {
  connectedPlatforms,
  isComputerBeingViewed,
  setConnection,
  startUserComputer,
  stopUserComputer,
} from "@/lib/computer/store";
import { DATE_FILTERED_SEARCH, SOCIAL_CONFIG, platformOfUrl } from "@/lib/social-platforms";

/**
 * Phase 2 of a deep run — a structured, read-only browsing pipeline on the user's cloud computer:
 *
 *   search URL ─► scroll results ─► open each promising post (by URL, or by clicking it and going Back)
 *              ─► read the post, click "Show more replies" / "Load more comments", scroll all comments
 *              └► author / commenters with intent = leads
 *   lead ─► open profile (+ LinkedIn "Contact info") ─► role, company, website, location, public email
 *        ─► email finder (company /contact /about /team → Hunter) ─► drafts
 *
 * The code drives the browser — it opens URLs, scrolls, goes Back, and clicks ONLY "show more"-type
 * controls and post text (an allowlist enforced inside Chrome; never Follow/Like/Reply/Repost/Message,
 * never typing or submitting) — and Gemini reads each page (visible text + links, or a screenshot as fallback)
 * to pick posts, qualify people and extract details. The browser keeps moving while AI reads the
 * previous page. Every lead is saved the moment it's found, then updated as profile/email arrive.
 */

/* ---------- Limits ---------- */

const MAX_POSTS_PER_SEARCH = 5;
const RESULT_SCROLLS = 3;
const POST_SCROLLS = 2;
const PROFILE_SCROLLS = 1;
/** "Show more replies" / "Load more comments" / "…see more" clicks per post (per scroll round: 3). */
const MAX_EXPAND_CLICKS = 8;
const FINISH_MARGIN_MS = 15_000;
/** Don't start these steps with less time left than this. */
const MIN_LEFT = { search: 55_000, post: 30_000, profile: 18_000 };
const HUMAN_WAIT_MS = 120_000;
const HUMAN_POLL_MS = 2_000;
const PAGE_TEXT_CHARS = 14_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Polite pause between page loads: 1-3 s. */
const politePause = () => sleep(1_000 + Math.random() * 2_000);

/** Paths the agent never opens: messaging, composers, settings, logins. */
const FORBIDDEN_PATH = /\/(messages?|messaging|direct|inbox|compose|chat|settings|account|intent\/(post|tweet)|submit|share)(\/|$|\?)/i;
const LOGIN_PATH = /\/(login|signin|sign-in|sign_in|i\/flow\/login|accounts\/login|checkpoint|challenge|uas\/login|authwall)(\/|$|\?)/i;
const CAPTCHA_TEXT = /captcha|are you a robot|verify you('| a)re (a )?human|unusual (traffic|activity)|press and hold|security check|i'm not a robot/i;
const VERIFY_TEXT = /two-factor|2-step verification|verification code|enter the code|confirm (it's|that it's) you|check your (phone|email) for a code/i;
const LOGIN_WALL_TEXT = /(sign in|log in) to (see|view|continue)|join linkedin|log in to x|sign in to x|see more on instagram|you must log in|create an account to (see|view)/i;

/* ---------- Model output schemas (lenient) ---------- */

const optStr = z
  .unknown()
  .optional()
  .transform((v) => (typeof v === "string" && v.trim() && !/^(null|unknown|n\/a|none|-)$/i.test(v.trim()) ? v.trim() : null));
const score = z.coerce
  .number()
  .catch(0)
  .transform((n) => Math.max(0, Math.min(100, Math.round(n))));
const blockedField = z
  .unknown()
  .optional()
  .transform((v) => (["login", "captcha", "verification", "other"].includes(String(v)) ? (v as HumanAction) : null));

const personSchema = z.object({
  who: z.unknown().optional().transform((v): "author" | "commenter" => (v === "commenter" ? "commenter" : "author")),
  personName: optStr,
  username: optStr,
  profileUrl: optStr,
  postUrl: optStr,
  excerpt: optStr,
  postedAt: optStr,
  reason: optStr,
  intentScore: score,
  fitScore: score,
  role: optStr,
  company: optStr,
  companyDomain: optStr,
  location: optStr,
  email: optStr,
});
const resultPostSchema = personSchema.extend({ isLead: z.unknown().optional().transform((v) => v === true || v === "true") });
const resultsSchema = z.object({ blocked: blockedField, posts: z.array(z.unknown()).catch([]) });
const postPageSchema = z.object({ blocked: blockedField, leads: z.array(z.unknown()).catch([]) });
const profileSchema = z.object({
  blocked: blockedField,
  personName: optStr,
  role: optStr,
  company: optStr,
  companyDomain: optStr,
  website: optStr,
  location: optStr,
  email: optStr,
  bio: optStr,
});
/** Kimi picks posts/comments by their number in the structured list (URLs/authors/dates come from the page). */
const pickSchema = z.object({
  index: z.coerce.number().int(),
  type: z.unknown().optional().transform((v): "lead" | "discussion" => (v === "lead" ? "lead" : "discussion")),
  intentScore: score,
  fitScore: score,
  reason: optStr,
  role: optStr,
  company: optStr,
  companyDomain: optStr,
  location: optStr,
  email: optStr,
});
const picksSchema = z.object({ blocked: blockedField, picks: z.array(z.unknown()).catch([]) });


const planSchema = z.object({
  searches: z
    .array(
      z.object({
        platform: z.enum(["x", "linkedin", "instagram", "reddit", "facebook", "google"]),
        query: z.string().trim().min(2).max(300),
      })
    )
    .min(1),
});
const draftSchema = z.object({
  replyComment: z.string().trim().min(1),
  directMessage: z.string().trim().min(1),
  coldEmail: z
    .object({ subject: z.string().trim().min(1), body: z.string().trim().min(1) })
    .nullish()
    .catch(null),
});

/* ---------- Types ---------- */

type SearchPlatform = SocialPlatform | "google";
type PlannedSearch = { platform: SearchPlatform; query: string; url: string };
type Task =
  | { kind: "search"; search: PlannedSearch }
  | { kind: "post"; url: string; platform: SearchPlatform; hint: string; postedAt: string | null }
  /** A post with no link on the results page: click its text there, read it, then go Back. */
  | { kind: "postClick"; resultsUrl: string; snippet: string; platform: SearchPlatform; postedAt: string | null }
  | { kind: "profile"; leadId: string; url: string; who: string };
type Page = { url: string; text: string; links: PageLink[]; items: PageItem[]; image: computer.ScreenshotResult | null };
type Person = z.infer<typeof personSchema>;
type SavedLead = {
  id: string;
  platform: LeadPlatform;
  who: string;
  personName: string | null;
  role: string | null;
  company: string | null;
  companyDomain: string | null;
  reason: string;
  post: string | null;
  email: string | null;
  score: number;
  intentScore: number;
  fitScore: number;
  postUrl: string;
};

export type DeepSearchResult = {
  /** True when the computer was started (the caller stops it after the run). */
  computerUsed: boolean;
  saved: number;
  /** Hint shown to the user when phase 2 was skipped or a sign-in expired. */
  notice: string | null;
  error?: unknown;
};

/* ---------- Entry point ---------- */

/**
 * Shares the run's reporter/counters with the web phase and dedupes against every lead already
 * saved for the business. Never throws for computer problems — it returns a notice instead so the
 * run still finishes with the web results.
 */
export async function runDeepSearch(
  runId: string,
  { business, reporter, deadline, leadCap }: { business: Business; reporter: Reporter; deadline: number; leadCap: number }
): Promise<DeepSearchResult> {
  const { report } = reporter;
  const userId = business.userId;
  const skip = (notice: string): DeepSearchResult => ({ computerUsed: false, saved: 0, notice });

  if (userId == null) return skip("Connect a social account for deeper results.");
  if (!computersConfigured()) return skip("Deep search is unavailable: the cloud computer service is not configured.");
  const platforms = await connectedPlatforms(userId);
  if (!platforms.length) return skip("Connect a social account for deeper results.");
  if (Date.now() > deadline - 60_000) return skip("Not enough time was left for the cloud computer this run.");

  await report({ step: "Browsing your connected accounts…", thinking: "Starting your cloud computer…", progress: 31 });

  let computerId: string;
  try {
    computerId = (await startUserComputer(userId, { waitMs: Math.min(90_000, deadline - Date.now() - 60_000) })).id;
    await report({ extra: { computerId } });
    await computer.ensureBrowser(computerId);
  } catch (err) {
    console.warn("[computer-agent] computer unavailable:", (err as Error).message);
    const msg = err instanceof ComputerError ? err.userMessage : "The cloud computer is unavailable right now.";
    await report({ thinking: "Cloud computer unavailable — keeping the web results" });
    return { computerUsed: false, saved: 0, notice: `${msg} Showing web results only.` };
  }

  const agent = new DeepAgent(runId, business, userId, computerId, platforms, reporter, deadline, leadCap - reporter.state.leadsFound);
  let error: unknown;
  try {
    await agent.run();
  } catch (err) {
    error = err;
    // Let the caller keep any leads already saved across both phases.
    console.error("[computer-agent] stopped early:", err);
    await report({ thinking: "The cloud computer stopped early — keeping what was found" });
  }
  await agent.finish();
  await report({ extra: { needsHuman: false, humanReason: null, humanAction: null }, progress: 99, thinking: "Wrapping up…" });
  return { computerUsed: true, saved: agent.saved, notice: agent.notice, error };
}

/** Stops the user's computer after a run to save credits — unless they're watching it on the Connect page. */
export async function releaseComputer(userId: number) {
  try {
    if (await isComputerBeingViewed(userId)) return;
    await stopUserComputer(userId);
  } catch (err) {
    console.warn("[computer-agent] could not stop the computer:", (err as Error).message);
  }
}

/* ---------- The agent ---------- */

class DeepAgent {
  saved = 0;
  notice: string | null = null;
  private steps = 0;
  /** Set when the run is finalizing: late background results are dropped, not saved. */
  private closed = false;
  private reserved = 0;
  private prospecting = new AbortController();
  private inserts = new Set<Promise<unknown>>();
  private brief: string;
  private started = Date.now();
  private currentUrl: string | null = null;

  private searches: Task[] = [];
  private posts: Task[] = [];
  private profiles: Task[] = [];
  private queued = new Set<string>();
  private skippedHosts = new Set<string>();

  private seenPosts = new Set<string>();
  private seenProfiles = new Set<string>();
  private savedLeads = new Map<string, SavedLead>();
  private drafted = new Set<string>();

  /** Background Kimi work (page reading, email lookups, drafts) running while the browser moves on. */
  private pending = new Set<Promise<void>>();
  private ai = limiter(3);
  private tools = createToolContext(undefined, 6);
  private humanBusy: Promise<"resumed" | "timeout" | "stopped"> | null = null;

  constructor(
    private runId: string,
    private business: Business,
    private userId: number,
    private computerId: string,
    private platforms: SocialPlatform[],
    private reporter: Reporter,
    private deadline: number,
    private leadCap: number
  ) {
    this.brief = businessBrief(business);
  }

  private get report() {
    return this.reporter.report;
  }
  private timeLeft() {
    return this.deadline - Date.now();
  }
  private progress() {
    const timeUsed = (Date.now() - this.started) / Math.max(1, this.deadline - this.started);
    return 30 + 69 * Math.min(1, Math.max(this.saved / this.leadCap, timeUsed));
  }

  /* ---- main loop: one browser step per turn ---- */

  async run() {
    await this.loadSeen();
    await this.makePlan();

    while (this.steps < MAX_COMPUTER_TURNS && this.timeLeft() > FINISH_MARGIN_MS) {
      if (this.saved >= this.leadCap || this.reserved >= this.leadCap) {
        await this.report({ thinking: `Target lead cap reached (${this.saved}/${this.leadCap}) — terminating computer session immediately to conserve credits.` });
        break;
      }
      if (await this.stopRequested()) {
        await this.report({ thinking: "Stopped by you — saving what was found" });
        break;
      }
      const task = this.nextTask();
      if (!task) {
        // Nothing to browse right now: wait for Gemini to finish reading pages (it may queue more).
        if (!this.pending.size) break;
        await Promise.race([Promise.race(this.pending), sleep(Math.max(0, this.timeLeft() - FINISH_MARGIN_MS))]);
        continue;
      }
      this.steps++;
      await this.report({ extra: { turns: this.steps }, progress: this.progress() });
      try {
        if (task.kind === "search") await this.doSearch(task.search);
        else if (task.kind === "post") await this.doPost(task);
        else if (task.kind === "postClick") await this.doPostClick(task);
        else await this.doProfile(task);
      } catch (err) {
        if (err instanceof ComputerError && err.isQuota) throw err; // out of credits / limit
        if (err instanceof ComputerError) await this.recoverComputer(err);
        else console.warn("[computer-agent] step failed:", (err as Error).message);
      }
    }
  }

  /** Lets in-flight reading/enrichment finish (within the budget), drafts the rest, then closes. */
  async finish() {
    const waitFor = (ms: number) => Promise.race([Promise.allSettled([...this.pending]), sleep(Math.max(0, ms))]);
    await waitFor(this.timeLeft() - 8_000);
    // Leads whose profile wasn't visited still get drafts.
    for (const lead of this.savedLeads.values()) if (!this.drafted.has(lead.id)) this.track(this.draft(lead));
    await waitFor(this.timeLeft() - 3_000);
    this.closed = true;
    await Promise.allSettled(this.inserts);
  }

  /** Profiles of saved leads first, then posts to read, then new searches. */
  private nextTask(): Task | null {
    const left = this.timeLeft();
    // Finish clicking through posts on the results page we're on before leaving it.
    const here = this.currentUrl && normalizeUrl(this.currentUrl);
    const i = this.posts.findIndex((t) => t.kind === "postClick" && normalizeUrl(t.resultsUrl) === here);
    if (i !== -1 && left > MIN_LEFT.post && this.reserved < this.leadCap) return this.posts.splice(i, 1)[0];
    if (this.profiles.length && left > MIN_LEFT.profile) return this.profiles.shift()!;
    if (this.reserved >= this.leadCap) return null;
    if (this.posts.length && left > MIN_LEFT.post) return this.posts.shift()!;
    if (this.searches.length && left > MIN_LEFT.search) return this.searches.shift()!;
    return null;
  }

  private enqueue(task: Task) {
    const url = taskUrl(task);
    const key = task.kind === "postClick" ? `postClick:${task.snippet.toLowerCase()}` : `${task.kind}:${normalizeUrl(url)}`;
    if (this.queued.has(key) || this.openRefusal(url)) return false;
    this.queued.add(key);
    (task.kind === "search" ? this.searches : task.kind === "profile" ? this.profiles : this.posts).push(task);
    return true;
  }

  private track(p: Promise<void>) {
    const wrapped: Promise<void> = p
      .catch((err) => console.warn("[computer-agent] background step failed:", (err as Error)?.message))
      .finally(() => this.pending.delete(wrapped));
    this.pending.add(wrapped);
  }

  /* ---- setup ---- */

  private async loadSeen() {
    const rows = await db
      .select({ postUrl: leads.postUrl, profileUrl: leads.profileUrl })
      .from(leads)
      .where(eq(leads.businessId, this.business.id));
    for (const r of rows) {
      this.seenPosts.add(postKeyOf(r.postUrl));
      if (r.profileUrl) this.seenProfiles.add(normalizeUrl(r.profileUrl));
    }
  }

  private async makePlan() {
    await this.report({ thinking: "Planning searches on your connected accounts…" });
    const labels = this.platforms.map((p) => `${p} (${SOCIAL_CONFIG[p].label})`).join(", ");
    let searches: { platform: SearchPlatform; query: string }[] = [];
    try {
      const result = await geminiJson(
        planSchema,
        `You plan targeted deep-prospecting searches for a browsing agent that finds high-yield buyers inside the user's signed-in social accounts.
Focus on HIGH-YIELD TARGETS:
1. Competitor post comments, migration pain, and switching discussions (e.g. "switching from [competitor]", "leaving [competitor]", "alternative to [competitor]").
2. Specific high-intent keyword discussions in professional communities and groups where people ask for recommendations.
Write 3 searches for EACH of these connected platforms: ${labels}.
Each search must surface people ASKING for a tool, COMPARING tools, COMPLAINING about a competitor or the status quo, or DISCUSSING the category (their replies hold buyers) — not vendors' own announcements.
Use each platform's own syntax:
- x: X search syntax with quotes and OR, e.g. ("alternative to [competitor]" OR "[competitor] alternative" OR "switching from [competitor]"), or ("recommend" OR "looking for" OR "anyone use") "[category]". Do NOT add since:/filter:/lang: (added automatically).
- reddit: 2-5 plain words matched against post titles, e.g. [competitor] alternative · [competitor] vs · best [category] tool. No operators.
- linkedin / instagram / facebook: 2-5 high-yield keywords or competitor migration phrases.
Order each platform's searches best first. Only posts from the last ${MAX_LEAD_AGE_DAYS} days are kept.
Reply with ONLY JSON: {"searches":[{"platform":"x"|"linkedin"|"instagram"|"reddit"|"facebook","query":string}]}`,
        this.brief,
        { maxTokens: 2_000, signal: AbortSignal.timeout(Math.min(30_000, Math.max(5_000, this.timeLeft() - 60_000))) }
      );
      searches = result?.searches ?? [];
    } catch (err) {
      console.warn("[computer-agent] planning failed, using fallback:", (err as Error).message);
    }

    // Every connected platform gets searches: Gemini's first, topped up from the fallback plan.
    const byPlatform = new Map<SearchPlatform, string[]>(this.platforms.map((p) => [p, []]));
    for (const s of [...searches, ...this.fallbackPlan()]) {
      const list = byPlatform.get(s.platform);
      if (list && list.length < 3 && !list.some((q) => q.toLowerCase() === s.query.toLowerCase())) list.push(s.query);
    }
    // Take turns between platforms (X #1, Reddit #1, X #2, Reddit #2, …) so none is starved of time.
    const perPlatform = Math.max(2, Math.ceil(6 / this.platforms.length));
    let n = 0;
    for (let round = 0; round < perPlatform; round++) {
      for (const [platform, queries] of byPlatform) {
        const query = queries[round];
        if (!query || platform === "google") continue;
        const url = SOCIAL_CONFIG[platform].searchUrl(query);
        if (this.enqueue({ kind: "search", search: { platform, query, url } })) n++;
      }
    }
    await this.report({
      thinking: `Planned ${n} searches across ${this.platforms.map((p) => SOCIAL_CONFIG[p].label).join(" & ")}`,
    });
  }

  /** Deterministic searches per platform (used to top up Gemini's plan). */
  private fallbackPlan(): { platform: SearchPlatform; query: string }[] {
    const b = this.business;
    const short = (t: string) => t.replace(/[?!.,"]/g, "").split(/\s+/).slice(0, 5).join(" ");
    const comps = b.competitors.slice(0, 2);
    const kws = b.keywords.map(short).filter(Boolean).slice(0, 3);
    const category = short(b.industry || b.name);
    const out: { platform: SearchPlatform; query: string }[] = [];
    for (const p of this.platforms) {
      if (p === "x") {
        comps.forEach((c) => out.push({ platform: p, query: `("alternative to ${c}" OR "${c} alternative" OR "switching from ${c}" OR "leaving ${c}")` }));
        out.push({ platform: p, query: `("recommend" OR "looking for" OR "anyone use") "${kws[0] ?? category}"` });
      } else {
        comps.forEach((c) => {
          out.push({ platform: p, query: `${c} alternative` });
          out.push({ platform: p, query: `switching from ${c}` });
        });
        kws.forEach((k) => out.push({ platform: p, query: k }));
      }
    }
    return out;
  }

  private label(p?: string | null) {
    return p === "google" ? "Google" : p ? (SOCIAL_CONFIG[p as SocialPlatform]?.label ?? p) : "the web";
  }

  /* ---- 1. search results: scroll, pick posts, save obvious leads ---- */

  private async doSearch(s: PlannedSearch) {
    const where = `${this.label(s.platform)} results for '${s.query}'`;
    await this.report({ thinking: `Searching ${where}…` });
    const page = await this.visit(s.url, RESULT_SCROLLS, where);
    if (!page) return;

    const items = this.recentItems(page);
    if (page.items.length) {
      await this.report({ thinking: `Reading ${items.length} recent posts in ${where}…` });
      this.track(this.ai(() => this.readResultItems(s, where, page, items)));
      return;
    }

    const links = this.relevantLinks(s.platform, page.links);
    await this.report({ thinking: `Reading ${where} (${links.length} posts & profiles on the page)…` });
    this.track(
      this.ai(async () => {
        if (this.closed || this.reserved >= this.leadCap) return;
        const result = await this.readWithAi(
          resultsSchema,
          `You read a ${this.label(s.platform)} search results page for a lead-research agent. Find posts whose AUTHOR (a real person — not a company page, vendor, the business itself or a competitor) recently expressed a need, a pain, or asked for recommendations that this business solves.
${recencyRule()} Never return posts older than that, and put the newest first.
Return up to ${Math.min(MAX_POSTS_PER_SEARCH, this.leadCap - this.reserved)} promising posts, best first, with the post's own URL and the author's profile URL copied EXACTLY from the Links list (never invent URLs; null if not listed).
isLead=true only when the snippet alone clearly shows intent — it is saved immediately. Every returned post is then opened, read in full and its comments checked for more leads.
"excerpt" must be copied VERBATIM from the visible text (the first ~80 characters of the post) — it is used to find and click the post when it has no link.
If the page is a login wall, CAPTCHA or verification screen instead of results, set "blocked".
Reply with ONLY JSON: {"blocked":"login"|"captcha"|"verification"|null,"posts":[{"postUrl":string,"profileUrl":string|null,"personName":string|null,"username":string|null,"excerpt":string,"postedAt":string|null,"isLead":boolean,"intentScore":number,"fitScore":number,"reason":string,"role":string|null,"company":string|null,"location":string|null}]}

${this.brief}`,
          page,
          links,
          true
        );
        if (!result) return;
        if (result.blocked) {
          await this.blocked(result.blocked, `${this.label(s.platform)} showed a ${result.blocked} screen`, page.url);
          return;
        }
        let queued = 0;
        for (const raw of result.posts) {
          if (this.reserved >= this.leadCap) break;
          const item = resultPostSchema.safeParse(raw);
          if (!item.success) continue;
          const p = toPercent(item.data);
          if (isTooOld(parsePostDate(p.postedAt))) continue; // older than a month: don't save or open
          const postUrl = this.knownUrl(p.postUrl, page);
          if (!postUrl) {
            // No link to the post on the results page (common on LinkedIn/Instagram/Facebook): click it instead.
            const snippet = (p.excerpt ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
            if (snippet.length >= 15 && queued < MAX_POSTS_PER_SEARCH) {
              if (this.enqueue({ kind: "postClick", resultsUrl: page.url, snippet, platform: s.platform, postedAt: p.postedAt })) queued++;
            }
            continue;
          }
          const person: Person = { ...p, who: "author", postUrl, profileUrl: this.knownUrl(p.profileUrl, page) ?? authorProfileFromPost(postUrl) };
          if (p.isLead) await this.saveLead(person, s.platform, `Found in ${where}`);
          if (this.reserved >= this.leadCap) break;
          // Open the post anyway: full text, plus commenters who may be leads too.
          const task: Task = { kind: "post", url: postUrl, platform: s.platform, hint: clip(p.excerpt ?? "", 160), postedAt: p.postedAt };
          if (queued < MAX_POSTS_PER_SEARCH && this.enqueue(task)) queued++;
        }
        await this.report({ thinking: `${queued} promising post${queued === 1 ? "" : "s"} from ${where} queued to read in full` });
      })
    );
  }

  /* ---- 2. a post: read it fully, expand and scroll all comments ---- */

  private async doPost(task: Extract<Task, { kind: "post" }>) {
    const host = hostOf(task.url);
    await this.report({ thinking: `Opening a post on ${host}${task.hint ? `: "${clip(task.hint, 60)}"` : ""}…` });
    const page = await this.visit(task.url, POST_SCROLLS, `post on ${host}`, "Reading the post and scrolling through its comments…", true);
    if (!page) return;
    this.analyzePost(page, task.platform, page.url || task.url, task.postedAt);
  }

  /** Results without post links: click the post on the results page, read it + comments, then Back. */
  private async doPostClick(task: Extract<Task, { kind: "postClick" }>) {
    const id = this.computerId;
    const onResults = this.currentUrl && normalizeUrl(this.currentUrl) === normalizeUrl(task.resultsUrl);
    if (!onResults) {
      if (this.openRefusal(task.resultsUrl)) return;
      await computer.openUrl(id, task.resultsUrl);
      this.currentUrl = task.resultsUrl;
      await politePause();
    }
    await this.report({ thinking: `Clicking a post: "${clip(task.snippet, 60)}"…` });
    // The post may be further down (results load as you scroll): look for it up to 3 screens down.
    let clicked = await computer.clickPostText(id, task.snippet);
    for (let i = 0; !clicked && i < 3 && this.timeLeft() > MIN_LEFT.post; i++) {
      await computer.act(id, { type: "scroll", x: 640, y: 450, direction: "down", amount: 10 });
      await sleep(1_300);
      clicked = await computer.clickPostText(id, task.snippet);
    }
    if (!clicked) {
      await this.report({ thinking: "Couldn't find that post on the page — moving on" });
      return;
    }
    await sleep(2_500);
    const after = await this.observe(task.resultsUrl);
    const navigated = normalizeUrl(after.url) !== normalizeUrl(task.resultsUrl);
    if (navigated && this.openRefusal(after.url)) {
      await computer.goBack(id); // landed somewhere we don't read (e.g. a login page)
      this.currentUrl = task.resultsUrl;
      return;
    }
    const page = await this.collect(after, navigated ? POST_SCROLLS : 0, "the post", "Reading the post and its comments…", true);
    if (page) this.analyzePost(page, task.platform, navigated ? page.url : task.resultsUrl, task.postedAt);

    // Back to the platform's results list (scroll position kept) for the next post.
    await this.report({ thinking: "Going back to the results…" });
    if (navigated) await computer.goBack(id);
    else await computer.act(id, { type: "key", key: "escape" }); // close a post overlay/modal
    await sleep(1_500);
    this.currentUrl = task.resultsUrl;
  }

  /** Kimi reads a post page (post + all loaded comments) in the background and saves every lead on it. */
  private analyzePost(page: Page, platform: SearchPlatform, threadUrl: string, postPostedAt: string | null) {
    const host = hostOf(threadUrl);
    if (page.items.length) {
      this.track(this.ai(() => this.readThreadItems(page, platform, threadUrl)));
      return;
    }
    const links = this.relevantLinks(platform, page.links);
    this.track(
      this.ai(async () => {
        if (this.closed || this.reserved >= this.leadCap) return;
        const result = await this.readWithAi(
          postPageSchema,
          `You read ONE social post page — the post AND all of its comments/replies — for a lead-research agent. Read every comment, not just the post.
Return up to ${this.leadCap - this.reserved} people on this page who are real potential buyers for the business below:
- the post AUTHOR (who="author") if their post shows a need, a pain or a request for recommendations;
- COMMENTERS / repliers (who="commenter") who say they have the same problem, ask which tool to use or what it's called, ask about pricing/features/alternatives, or complain about a competitor or the status quo.
Not leads: the business itself, competitors or vendors pitching their product, people offering services, bots, generic praise ("great post!").
${recencyRule()} Give each person the date of THEIR OWN post or comment.
Copy profileUrl (and, for a comment, its own permalink as postUrl when one is listed) EXACTLY from the Links list — never invent URLs; use null if not listed.
Only fill name/role/company/location/email when visible on the page. excerpt = their own words (max 300 chars). reason = one sentence quoting their need.
If the page is a login wall, CAPTCHA or verification screen, set "blocked".
Reply with ONLY JSON: {"blocked":"login"|"captcha"|"verification"|null,"leads":[{"who":"author"|"commenter","personName":string|null,"username":string|null,"profileUrl":string|null,"postUrl":string|null,"excerpt":string,"postedAt":string|null,"reason":string,"intentScore":number,"fitScore":number,"role":string|null,"company":string|null,"companyDomain":string|null,"location":string|null,"email":string|null}]}

${this.brief}`,
          page,
          links,
          true
        );
        if (!result) return;
        if (result.blocked) {
          await this.blocked(result.blocked, `${host} showed a ${result.blocked} screen`, page.url);
          return;
        }
        // The post's own date (from the results page or the post itself) bounds its comments.
        const authorDate = result.leads.map((r) => personSchema.safeParse(r)).find((r) => r.success && r.data.who === "author");
        const threadDate = postPostedAt ?? (authorDate?.success ? authorDate.data.postedAt : null);
        const recentPost = !isTooOld(parsePostDate(threadDate)) && (!!threadDate || DATE_FILTERED_SEARCH.has(platform));
        let found = 0;
        for (const raw of result.leads) {
          if (this.reserved >= this.leadCap) break;
          const item = personSchema.safeParse(raw);
          if (!item.success) continue;
          const p = toPercent(item.data);
          const own = this.knownUrl(p.postUrl, page);
          const postUrl = own && normalizeUrl(own) !== normalizeUrl(threadUrl) ? own : threadUrl;
          const profileUrl = this.knownUrl(p.profileUrl, page) ?? (p.who === "author" ? authorProfileFromPost(threadUrl) : null);
          const note = p.who === "commenter" ? `Commented on ${threadUrl}` : "Author of the post";
          // A commenter's date unknown → the post's date bounds it (comments are never older than the post).
          const postedAt = p.postedAt ?? (p.who === "author" ? threadDate : null);
          if (await this.saveLead({ ...p, postUrl, profileUrl, postedAt }, platform, note, page.text, threadUrl, recentPost)) found++;
        }
        await this.report({
          thinking: found
            ? `Found ${found} lead${found === 1 ? "" : "s"} in a ${host} post and its comments`
            : `No buyers in that ${host} post or its comments — next`,
        });
      })
    );
  }

  /* ---- structured posts/comments (X, Reddit): Kimi picks by number, the page supplies URLs ---- */

  /** Posts/comments with a URL, newest first, inside the 30-day window (unknown dates kept for Kimi to judge). */
  private recentItems(page: Page, newestFirst = true) {
    const items = page.items.filter((i) => i.url && !isTooOld(parsePostDate(i.time)));
    if (newestFirst) items.sort((a, b) => (parsePostDate(b.time)?.getTime() ?? 0) - (parsePostDate(a.time)?.getTime() ?? 0));
    return items.slice(0, 50);
  }

  private itemList(items: PageItem[], rootUrl?: string) {
    const root = rootUrl ? normalizeUrl(rootUrl) : null;
    return items
      .map((it, i) => {
        const tag = root && normalizeUrl(it.url) === root ? "ORIGINAL POST" : it.kind === "comment" ? "comment" : rootUrl ? "reply" : "post";
        const who = [it.name, it.author].filter(Boolean).join(" ") || "unknown";
        return `[${i}] ${tag} · ${who} · ${it.time ? it.time.slice(0, 10) : "date unknown"}\n    ${clip(it.text.replace(/\s+/g, " "), 450)}`;
      })
      .join("\n");
  }

  private async readResultItems(s: PlannedSearch, where: string, page: Page, items: PageItem[]) {
    if (!items.length) {
      await this.report({ thinking: `No posts from the last ${MAX_LEAD_AGE_DAYS} days in ${where}` });
      return;
    }
    const result = await this.askAi(
      picksSchema,
      `You read ${this.label(s.platform)} search results (a numbered list of posts/replies) for a lead-research agent working for the business below.
Pick up to ${Math.min(8, this.leadCap - this.reserved)} items, best first. If any item is on-topic, return it (as "lead" or "discussion") — an empty list only when nothing relates to the business at all:
- type "lead": the author is a real person who needs this — asks for a tool/recommendation, compares or complains about a competitor or the status quo, asks what tool someone uses, describes the pain. Score them.
- type "discussion": an on-topic post whose REPLIES likely contain such people (e.g. "what analytics do you use?", a competitor's launch/milestone thread, a comparison). The agent opens it and reads every reply.
Skip: the business itself, vendors promoting their own product, spam, job posts, off-topic items.
${recencyRule()}
intentScore/fitScore are 0-100 (e.g. 85 — NOT 0-10). reason = one sentence quoting their words. Only fill role/company/location/email when visible.
Reply with ONLY JSON: {"blocked":null,"picks":[{"index":number,"type":"lead"|"discussion","intentScore":number,"fitScore":number,"reason":string,"role":string|null,"company":string|null,"location":string|null}]}

${this.brief}`,
      `Search: ${s.query}\n\n${this.itemList(items)}`
    );
    if (!result) return;
    let saved = 0;
    let queued = 0;
    for (const raw of result.picks) {
      if (this.reserved >= this.leadCap) break;
      const parsed = pickSchema.safeParse(raw);
      if (!parsed.success) continue;
      const pick = toPercent(parsed.data);
      const item = items[pick.index];
      if (!item) continue;
      if (process.env.DEBUG_DEEP) console.log("[computer-agent] pick", pick.index, pick.type, pick.intentScore, item.url, "refusal:", this.openRefusal(item.url));
      if (pick.type === "lead" && (await this.saveItem(item, pick, s.platform, `Found in ${where}`, page.text))) saved++;
      if (this.reserved >= this.leadCap) break;
      // Open it either way: the full thread and its replies may hold more buyers.
      if (queued < MAX_POSTS_PER_SEARCH && this.enqueue({ kind: "post", url: item.url, platform: s.platform, hint: clip(item.text, 160), postedAt: item.time })) queued++;
    }
    await this.report({
      thinking: `${where}: ${saved} lead${saved === 1 ? "" : "s"} saved, ${queued} thread${queued === 1 ? "" : "s"} queued to read`,
    });
  }

  private async readThreadItems(page: Page, platform: SearchPlatform, threadUrl: string) {
    const items = this.recentItems(page, false); // thread order: original post first, then replies
    const host = hostOf(threadUrl);
    if (!items.length) return;
    const result = await this.askAi(
      picksSchema,
      `You read ONE ${this.label(platform)} thread — the ORIGINAL POST and its replies/comments, as a numbered list — for a lead-research agent working for the business below. Read every reply.
Pick up to ${this.leadCap - this.reserved} real potential buyers (type "lead"): they ask for a tool or recommendation, ask what something is called / costs / how it compares, say they have the same problem, or complain about a competitor or the status quo. The original post's author counts too if they show the need.
Skip: the business itself, vendors/competitors promoting their product, people offering services, bots, generic praise.
${recencyRule()}
intentScore/fitScore are 0-100 (e.g. 85 — NOT 0-10). reason = one sentence quoting their words. Only fill role/company/location/email when visible.
Reply with ONLY JSON: {"blocked":null,"picks":[{"index":number,"type":"lead","intentScore":number,"fitScore":number,"reason":string,"role":string|null,"company":string|null,"location":string|null,"email":string|null}]}

${this.brief}`,
      this.itemList(items, threadUrl)
    );
    if (!result) return;
    const root = normalizeUrl(threadUrl);
    let found = 0;
    for (const raw of result.picks) {
      if (this.reserved >= this.leadCap) break;
      const parsed = pickSchema.safeParse(raw);
      if (!parsed.success) continue;
      const pick = toPercent(parsed.data);
      const item = items[pick.index];
      if (!item) continue;
      const note = normalizeUrl(item.url) === root ? "Author of the post" : `Replied in ${threadUrl}`;
      if (await this.saveItem(item, pick, platform, note, page.text)) found++;
    }
    await this.report({
      thinking: found
        ? `Found ${found} lead${found === 1 ? "" : "s"} in a ${host} thread and its replies`
        : `No buyers in that ${host} thread — next`,
    });
  }

  /** Saves a structured item: its own URL (post or reply/comment permalink), author, profile and exact date. */
  private saveItem(item: PageItem, pick: z.infer<typeof pickSchema>, platform: SearchPlatform, note: string, pageText: string) {
    const person: Person = {
      who: item.kind === "comment" ? "commenter" : "author",
      personName: item.name,
      username: item.author,
      profileUrl: item.authorUrl,
      postUrl: item.url,
      excerpt: clip(item.text, 300),
      postedAt: item.time,
      reason: pick.reason,
      intentScore: pick.intentScore,
      fitScore: pick.fitScore,
      role: pick.role,
      company: pick.company,
      companyDomain: pick.companyDomain,
      location: pick.location,
      email: pick.email,
    };
    return this.saveLead(person, platform, note, pageText);
  }

  /** Text-only Kimi call for the structured lists (no links/screenshot needed). */
  private async askAi<S extends z.ZodType>(schema: S, system: string, user: string): Promise<z.infer<S> | null> {
    if (this.closed || this.reserved >= this.leadCap || this.timeLeft() < 5_000) return null;
    try {
      const result = await geminiJson(schema, system, user, {
        signal: AbortSignal.any([this.prospecting.signal, this.pageReadTimeout()]),
        maxTokens: 6_000,
      });
      if (process.env.DEBUG_DEEP) console.log("[computer-agent] gemini picks:", JSON.stringify(result).slice(0, 1500));
      return result;
    } catch (err) {
      if (!this.prospecting.signal.aborted) console.warn("[computer-agent] reading items failed:", (err as Error).message);
      return null;
    }
  }

  /* ---- 3. a lead's profile: role, company, website, location, public email ---- */

  private async doProfile(task: Extract<Task, { kind: "profile" }>) {
    await this.report({ thinking: `Opening ${task.who}'s profile…` });
    const page = await this.visit(task.url, PROFILE_SCROLLS, `${task.who}'s profile`);
    if (!page) return;

    // LinkedIn keeps website/email in the "Contact info" overlay.
    if (/linkedin\.com\/in\//i.test(task.url) && this.timeLeft() > MIN_LEFT.profile) {
      const contactUrl = `${task.url.split("?")[0].replace(/\/+$/, "")}/overlay/contact-info/`;
      await this.report({ thinking: `Checking ${task.who}'s contact info…` });
      const contact = await this.visit(contactUrl, 0, `${task.who}'s contact info`);
      if (contact) {
        page.text = clip(`${page.text}\n\n--- Contact info ---\n${contact.text}`, PAGE_TEXT_CHARS + 4_000);
        page.links.push(...contact.links);
      }
    }

    this.track(
      this.ai(async () => {
        const lead = this.savedLeads.get(task.leadId);
        if (!lead) return;
        const links = page.links.filter((l) => !/(^|\.)google\.|facebook\.com\/sharer|linkedin\.com\/(feed|search)/i.test(l.url)).slice(0, 60);
        const result = await this.readWithAi(
          profileSchema,
          `You read a person's social profile page. Extract only what is visible: full name, current role/title, company, the company's website domain (e.g. "acme.com"), personal or company website, location, a short bio, and an email ONLY if it is literally shown on the page (never guess or construct one).
If the page is a login wall, CAPTCHA or verification screen, set "blocked".
Reply with ONLY JSON: {"blocked":"login"|"captcha"|"verification"|null,"personName":string|null,"role":string|null,"company":string|null,"companyDomain":string|null,"website":string|null,"location":string|null,"email":string|null,"bio":string|null}`,
          page,
          links
        );
        if (!result) return;
        if (result.blocked) {
          await this.blocked(result.blocked, `${hostOf(task.url)} showed a ${result.blocked} screen`, page.url);
          return;
        }
        await this.enrich(lead, result, page.text);
      })
    );
  }

  private async enrich(lead: SavedLead, p: z.infer<typeof profileSchema>, pageText: string) {
    if (this.closed) return;
    const ownHost = hostOf(this.business.website);
    const domain = cleanDomain(p.companyDomain) ?? cleanDomain(p.website);
    lead.personName ??= p.personName;
    lead.role ??= p.role;
    lead.company ??= p.company;
    lead.companyDomain ??= domain && domain !== ownHost ? domain : null;

    // Email: shown on the profile (checked against the page text), else the existing finder
    // (company /contact, /about, /team pages → Hunter if configured). Never guessed.
    let email: { email: string; source: EmailSource; confidence: number } | null = null;
    if (!lead.email && p.email && /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(p.email) && pageText.toLowerCase().includes(p.email.toLowerCase())) {
      email = { email: p.email.toLowerCase(), source: "post", confidence: 90 };
    } else if (!lead.email && this.timeLeft() > 10_000) {
      await this.report({ thinking: `Looking for a public email for ${lead.who}…` });
      const hit = await findEmail(this.tools, {
        personName: lead.personName,
        companyDomain: lead.companyDomain,
        publicText: `${p.bio ?? ""}\n${pageText.slice(0, 4_000)}`,
      }).catch(() => null);
      if (hit) email = { email: hit.email, source: hit.source, confidence: hit.confidence };
    }

    if (this.closed) return;
    await db
      .update(leads)
      .set({
        personName: lead.personName && clip(lead.personName, 120),
        role: lead.role && clip(lead.role, 120),
        company: lead.company && clip(lead.company, 120),
        companyDomain: lead.companyDomain,
        ...(p.location ? { location: clip(p.location, 120) } : {}),
        ...(email ? { email: email.email, emailSource: email.source, emailConfidence: email.confidence } : {}),
      })
      .where(eq(leads.id, lead.id));
    if (email) {
      lead.email = email.email;
      this.reporter.state.emailsFound++;
    }
    await this.report({
      thinking: email
        ? `Found ${lead.who}'s email (${email.source === "post" ? "on their profile" : email.source === "hunter" ? "via Hunter" : "on their company site"})`
        : `Got ${lead.who}'s details${lead.role || lead.company ? `: ${[lead.role, lead.company].filter(Boolean).join(" at ")}` : ""}`,
    });
    this.track(this.draft(lead));
  }

  /* ---- browser (open URL + scroll only) ---- */

  /** Opens a URL, reads it, scrolls `scrolls` times reading as it goes. Handles login walls / CAPTCHAs. */
  private async visit(url: string, scrolls: number, label: string, scrollThought?: string, expand = false): Promise<Page | null> {
    if (this.openRefusal(url)) return null;
    await computer.openUrl(this.computerId, url);
    this.currentUrl = url;
    await politePause();
    return this.collect(await this.observe(url), scrolls, label, scrollThought, expand);
  }

  /**
   * Reads the current page: checks for blockers, then (optionally) clicks "Show more replies" /
   * "Load more comments" / "…see more" and scrolls, merging the text and links it sees.
   */
  private async collect(first: Page, scrolls: number, label: string, scrollThought?: string, expand = false): Promise<Page | null> {
    const block = this.detectBlock(first);
    if (block) {
      const outcome = await this.blocked(block.action, block.reason, first.url);
      if (outcome !== "resumed") return null;
      first = await this.observe(first.url);
    }

    const seenLines = new Set<string>();
    const text: string[] = [];
    const links = new Map<string, PageLink>();
    const items = new Map<string, PageItem>();
    const merge = (p: Page) => {
      for (const it of p.items) if (!items.has(normalizeUrl(it.url))) items.set(normalizeUrl(it.url), it);
      for (const line of p.text.split("\n")) {
        const t = line.trim();
        if (t && !seenLines.has(t)) {
          seenLines.add(t);
          text.push(t);
        }
      }
      for (const l of p.links) if (!links.has(l.url)) links.set(l.url, l);
    };
    merge(first);

    let clicks = 0;
    const expandHere = async () => {
      let round = 0;
      while (expand && clicks < MAX_EXPAND_CLICKS && round < 3 && this.timeLeft() > FINISH_MARGIN_MS) {
        const clicked = await computer.clickExpander(this.computerId);
        if (!clicked) break;
        clicks++;
        round++;
        await this.report({ thinking: `Clicking "${clip(clicked, 30)}" to load more comments…` });
        await sleep(1_300);
        const now = await this.observe(first.url);
        if (normalizeUrl(now.url) !== normalizeUrl(first.url) && this.openRefusal(now.url)) {
          await computer.goBack(this.computerId); // never stay on a page we don't read
          break;
        }
        merge(now);
      }
    };

    await expandHere();
    for (let i = 0; i < scrolls && this.timeLeft() > FINISH_MARGIN_MS; i++) {
      await this.report({ thinking: scrollThought ?? `Scrolling ${label}…` });
      await computer.act(this.computerId, { type: "scroll", x: 640, y: 450, direction: "down", amount: 10 });
      await sleep(1_500);
      merge(await this.observe(first.url));
      await expandHere();
    }
    return { url: first.url, text: clip(text.join("\n"), PAGE_TEXT_CHARS), links: [...links.values()], items: [...items.values()], image: first.image };
  }

  /** Page text + links; a screenshot only when text isn't available (Kimi then reads the image). */
  private async observe(fallbackUrl: string): Promise<Page> {
    const page = await computer.readPage(this.computerId).catch(() => null);
    if (page && page.text.trim().length > 40) {
      if (page.url) this.currentUrl = page.url;
      return { url: page.url ?? fallbackUrl, text: page.text, links: page.links, items: page.items, image: null };
    }
    const image = visionEnabled() ? await computer.screenshot(this.computerId).catch(() => null) : null;
    return { url: this.currentUrl ?? fallbackUrl, text: page?.text ?? "", links: page?.links ?? [], items: page?.items ?? [], image };
  }

  private detectBlock(p: Page): { action: HumanAction; reason: string } | null {
    const platform = platformOfUrl(p.url);
    const site = platform ? this.label(platform) : hostOf(p.url) || "The site";
    let path = "";
    try {
      path = new URL(p.url).pathname;
    } catch {}
    const head = p.text.slice(0, 3_000);
    if (CAPTCHA_TEXT.test(head)) return { action: "captcha", reason: `${site} is showing a "verify you're human" check` };
    if (VERIFY_TEXT.test(head)) return { action: "verification", reason: `${site} is asking for a verification code` };
    if (LOGIN_PATH.test(path) || (p.text.length < 2_500 && LOGIN_WALL_TEXT.test(head)))
      return { action: "login", reason: `${site} wants you to sign in again` };
    return null;
  }

  /** Why a URL must not be opened (null = OK). The agent only ever opens URLs and scrolls. */
  private openRefusal(url: string): string | null {
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      return "invalid URL";
    }
    if (u.protocol !== "https:" && u.protocol !== "http:") return "not http(s)";
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host) || host.endsWith(".local") || host.includes(":")) return "private host";
    if ([...this.skippedHosts].some((h) => host === h || host.endsWith(`.${h}`))) return "skipped";
    if (FORBIDDEN_PATH.test(u.pathname) || LOGIN_PATH.test(u.pathname)) return "forbidden path";
    const social = platformOfUrl(url);
    if (social && social !== "reddit" && !this.platforms.includes(social)) return "not connected";
    return null;
  }

  private async recoverComputer(err: ComputerError) {
    console.warn("[computer-agent] computer error, restarting once:", err.message);
    this.computerId = (await startUserComputer(this.userId, { waitMs: Math.min(60_000, Math.max(5_000, this.timeLeft() - 30_000)) })).id;
    await computer.ensureBrowser(this.computerId);
  }

  /* ---- Kimi reads pages ---- */

  private pageReadTimeout() {
    return AbortSignal.timeout(Math.max(5_000, Math.min(60_000, this.timeLeft() - 3_000)));
  }

  private async readWithAi<S extends z.ZodType>(
    schema: S, system: string, page: Page, links: PageLink[], qualifying = false
  ): Promise<z.infer<S> | null> {
    if (this.closed || this.timeLeft() < 5_000) return null;
    const linkList = links.length ? links.map((l) => `${l.url}${l.text ? ` — ${clip(l.text, 80)}` : ""}`).join("\n") : "(no links available)";
    const text = `Page URL: ${page.url}\n\nLinks on the page:\n${linkList}\n\nVisible text:\n${page.text || "(no text — see the screenshot)"}`;
    const timeout = this.pageReadTimeout();
    const signal = qualifying ? AbortSignal.any([this.prospecting.signal, timeout]) : timeout;
    try {
      return page.image || !page.text.trim()
        ? await geminiLookJson(schema, system, text, page.image, { signal })
        : await geminiJson(schema, system, text, { signal, maxTokens: 6_000 });
    } catch (err) {
      if (!qualifying || !this.prospecting.signal.aborted) console.warn("[computer-agent] reading page failed:", (err as Error).message);
      return null;
    }
  }

  /** Links worth showing Kimi for this platform (posts, comments and profiles), max 150. */
  private relevantLinks(platform: SearchPlatform, links: PageLink[]) {
    const ok = (url: string): boolean => {
      let u: URL;
      try {
        u = new URL(url);
      } catch {
        return false;
      }
      const host = u.hostname.replace(/^www\./, "");
      const path = u.pathname;
      if (FORBIDDEN_PATH.test(path) || LOGIN_PATH.test(path)) return false;
      switch (platform) {
        case "x":
          return (
            /^(x|twitter)\.com$/.test(host) &&
            !/^\/(search|home|explore|i|settings|notifications|messages|hashtag|compose|tos|privacy)(\/|$)/.test(path) &&
            /^\/[A-Za-z0-9_]{1,15}(\/status\/\d+)?\/?$/.test(path)
          );
        case "linkedin":
          return host.endsWith("linkedin.com") && /^\/(in|feed\/update|posts|company)\//.test(path);
        case "reddit":
          return host.endsWith("reddit.com") && /^\/(r\/[^/]+\/comments|user|u)\//.test(path);
        case "instagram":
          return host.endsWith("instagram.com") && path.length > 1 && !/^\/(explore|accounts|direct|about|legal)(\/|$)/.test(path);
        case "facebook":
          return host.endsWith("facebook.com") && /(\/posts\/|\/permalink|story_fbid|\/groups\/[^/]+\/(posts|permalink)\/|profile\.php|^\/[A-Za-z0-9.]+\/?$)/.test(path + u.search);
        case "google":
          return !/(^|\.)(google\.[a-z.]+|gstatic\.com)$/.test(host);
        default:
          return false;
      }
    };
    return links.filter((l) => ok(l.url)).slice(0, 150);
  }

  /** A URL the model returned, accepted only if it is actually on the page (no invented links). */
  private knownUrl(raw: string | null, page: Page): string | null {
    const url = safeUrl(raw);
    if (!url) return null;
    // Case-insensitive (models often lowercase handles); return the page's own spelling of the link.
    const key = normalizeUrl(url).toLowerCase();
    const hit = page.links.find((l) => normalizeUrl(l.url).toLowerCase() === key);
    if (hit) return hit.url;
    return normalizeUrl(page.url).toLowerCase() === key ? page.url : null;
  }

  /* ---- saving ---- */

  /**
   * Saves a lead right away (so it shows up live), then queues their profile for enrichment.
   * `threadUrl`: commenters without their own permalink get a per-person URL on that thread.
   */
  private async saveLead(
    p: Person,
    from: SearchPlatform,
    note: string,
    pageText?: string,
    threadUrl?: string,
    /** The post itself is known to be from the last month (used when a commenter's date isn't shown). */
    recentPost = false
  ): Promise<boolean> {
    if (this.closed || this.reserved >= this.leadCap) return false;
    if (p.intentScore < MIN_INTENT || !p.reason) return false;
    let postUrl = publicUrl(safeUrl(p.postUrl) ?? safeUrl(p.profileUrl));
    if (!postUrl || /\/search(\/|\?|$)/.test(new URL(postUrl).pathname)) return false;
    if (p.who === "commenter" && threadUrl && normalizeUrl(postUrl) === normalizeUrl(threadUrl)) {
      postUrl = `${postUrl.split("#")[0]}#by-${encodeURIComponent((p.username ?? p.personName ?? "commenter").replace(/^@/, ""))}`;
    }

    // Last month only. A known date must be inside the window; an unknown date is accepted only when
    // it came from a date-filtered search (X since:, LinkedIn past-month, Reddit t=month, Google past month)
    // or a commenter under a post that is itself recent.
    const postedAt = parsePostDate(p.postedAt);
    if (isTooOld(postedAt)) return false;
    if (!postedAt && !recentPost && !DATE_FILTERED_SEARCH.has(from)) return false;

    const profileUrl = publicUrl(safeUrl(p.profileUrl));
    const profileKey = profileUrl ? normalizeUrl(profileUrl) : null;
    const postKey = postKeyOf(postUrl);
    if (this.seenPosts.has(postKey) || (profileKey && this.seenProfiles.has(profileKey))) return false;
    this.seenPosts.add(postKey);
    if (profileKey) this.seenProfiles.add(profileKey);

    const platform: LeadPlatform = platformOfUrl(postUrl) ?? (from === "google" ? "web" : from);
    const ownHost = hostOf(this.business.website);
    const domain = cleanDomain(p.companyDomain);
    const companyDomain = domain && domain !== ownHost ? domain : null;
    const score = Math.round(p.intentScore * 0.6 + p.fitScore * 0.4);
    const reason = clip(p.reason, 240);
    const shownEmail = p.email && pageText?.toLowerCase().includes(p.email.toLowerCase()) ? p.email.toLowerCase() : null;

    this.reserved++;
    const insert = db
      .insert(leads)
      .values({
        businessId: this.business.id,
        runId: this.runId,
        platform,
        source: "computer",
        personName: p.personName && clip(p.personName, 120),
        username: p.username && clip(p.username, 120),
        profileUrl,
        role: p.role && clip(p.role, 120),
        company: p.company && clip(p.company, 120),
        companyDomain,
        location: p.location && clip(p.location, 120),
        email: shownEmail,
        emailSource: shownEmail ? "post" : null,
        emailConfidence: shownEmail ? 90 : null,
        postUrl,
        postExcerpt: p.excerpt && clip(p.excerpt, 300),
        postedAt,
        intentScore: p.intentScore,
        fitScore: p.fitScore,
        score,
        reason,
        screenshotNote: clip(note, 300),
      })
      .onConflictDoNothing()
      .returning({ id: leads.id }).execute();
    const saved = insert.then(([row]) => {
      if (!row) {
        this.reserved--;
        return null;
      }
      this.saved++;
      if (this.saved >= this.leadCap) this.prospecting.abort();
      const { state } = this.reporter;
      state.leadsFound++;
      if (score >= HOT_SCORE) state.hotLeads++;
      if (shownEmail) state.emailsFound++;
      return row;
    }).catch((error) => {
      this.reserved--;
      throw error;
    }).finally(() => this.inserts.delete(saved));
    this.inserts.add(saved);
    const row = await saved;
    if (!row || this.closed) return !!row;
    const who = p.personName ?? (p.username ? `@${p.username.replace(/^@/, "")}` : hostOf(postUrl));
    const lead: SavedLead = {
      id: row.id,
      platform,
      who,
      personName: p.personName,
      role: p.role,
      company: p.company,
      companyDomain,
      reason,
      post: p.excerpt,
      email: shownEmail,
      score,
      intentScore: p.intentScore,
      fitScore: p.fitScore,
      postUrl,
    };
    this.savedLeads.set(row.id, lead);
    void dispatchLeadAlert(
      {
        id: row.id,
        platform,
        personName: p.personName && clip(p.personName, 120),
        username: p.username && clip(p.username, 120),
        profileUrl,
        role: p.role && clip(p.role, 120),
        company: p.company && clip(p.company, 120),
        companyDomain,
        location: p.location && clip(p.location, 120),
        email: shownEmail,
        postUrl,
        postExcerpt: p.excerpt && clip(p.excerpt, 300),
        intentScore: p.intentScore,
        fitScore: p.fitScore,
        score,
        reason,
        source: "computer",
        postedAt,
      },
      this.business
    ).catch((err) => console.warn("[computer-agent] webhook alert dispatch failed:", err));
    await this.report({ thinking: `New lead: ${who} — ${clip(reason, 70)}`, progress: this.progress() });

    // Next: their profile (role, company, website, email). Without a profile to visit, draft now.
    // Reddit profiles rarely add role/company, so Reddit leads are drafted right away.
    const visitProfile = profileUrl && platform !== "reddit";
    if (!(visitProfile && this.enqueue({ kind: "profile", leadId: row.id, url: profileUrl, who }))) this.track(this.draft(lead));
    return true;
  }

  /** Drafts a reply, a DM and (with an email) a cold email. Nothing is ever sent automatically. */
  private async draft(lead: SavedLead) {
    if (this.drafted.has(lead.id) || this.closed) return;
    this.drafted.add(lead.id);
    await this.ai(async () => {
      if (this.timeLeft() < 4_000 || this.closed) return;
      const b = this.business;
      const result = await geminiJson(
        draftSchema,
        `You write outreach drafts for ${b.name} (${b.website}) that a human will review and send manually.
- replyComment: a public reply to their post/comment, max 80 words. Helpful first; mention ${b.name} at most once, softly, only if relevant. No hype.
- directMessage: a short private message, max 60 words, friendly, references what they wrote, ends with a low-pressure question.
- coldEmail: ONLY when hasEmail is true — {"subject": max 8 words, "body": max 120 words, plain text, references their post, one soft CTA}. Otherwise null.
Write naturally like a peer, in the language of the post.
Reply with ONLY JSON: {"replyComment":string,"directMessage":string,"coldEmail":{"subject":string,"body":string}|null}

${this.brief}`,
        JSON.stringify({
          platform: lead.platform,
          person: lead.who,
          role: lead.role,
          company: lead.company,
          hasEmail: !!lead.email,
          whyLead: lead.reason,
          theyWrote: lead.post,
        }),
        { maxTokens: 2_000, signal: AbortSignal.timeout(Math.max(4_000, Math.min(30_000, this.timeLeft()))) }
      ).catch(() => null);
      if (!result) return;
      const drafts: LeadDrafts = {
        replyComment: words(result.replyComment, 80),
        directMessage: words(result.directMessage, 60),
        coldEmail:
          lead.email && result.coldEmail ? { subject: clip(result.coldEmail.subject, 120), body: words(result.coldEmail.body, 160) } : null,
      };
      await db.update(leads).set({ drafts }).where(eq(leads.id, lead.id));

      // Automated Pipeline Engine: execute active pipelines for this lead
      void dispatchPipelineActions(
        {
          id: lead.id,
          businessId: this.business.id,
          userId: this.business.userId,
          personName: lead.personName,
          username: lead.who,
          company: lead.company,
          role: lead.role,
          platform: lead.platform,
          score: lead.score,
          intentScore: lead.intentScore,
          fitScore: lead.fitScore,
          reason: lead.reason,
          postUrl: lead.postUrl,
          postExcerpt: lead.post,
          email: lead.email,
          drafts,
        },
        this.business
      ).catch((err) => console.warn("[computer-agent] pipeline action dispatch failed:", err));
    });
  }

  /* ---- human in the loop ---- */

  /** A login wall / CAPTCHA / verification was seen: ask the user (one request at a time). */
  private blocked(action: HumanAction, reason: string, url: string) {
    this.humanBusy ??= this.requestHuman(action, reason, url).finally(() => (this.humanBusy = null));
    return this.humanBusy;
  }

  private async requestHuman(action: HumanAction, reason: string, url: string): Promise<"resumed" | "timeout" | "stopped"> {
    const platform = platformOfUrl(url);
    const host = hostOf(url);
    await this.reporter.flush();
    await this.report({
      thinking: `Waiting for you: ${reason}`,
      extra: { needsHuman: true, humanReason: reason, humanAction: action },
    });

    // The wait counts toward the run budget.
    const until = Math.min(Date.now() + HUMAN_WAIT_MS, this.deadline - FINISH_MARGIN_MS);
    while (Date.now() < until) {
      await sleep(HUMAN_POLL_MS);
      const [row] = await db
        .select({ needsHuman: leadRuns.needsHuman, stopRequested: leadRuns.stopRequested })
        .from(leadRuns)
        .where(eq(leadRuns.id, this.runId))
        .limit(1);
      if (!row || row.stopRequested) return "stopped";
      if (!row.needsHuman) {
        await this.report({ thinking: "Thanks! Continuing…", extra: { humanReason: null, humanAction: null } });
        if (action === "login" && platform) await setConnection(this.userId, platform, "connected", { verified: true }).catch(() => {});
        return "resumed";
      }
    }

    // Nobody came: skip this site and move on.
    await this.report({
      thinking: `No response — skipping ${host || "this site"}`,
      extra: { needsHuman: false, humanReason: null, humanAction: null },
    });
    (platform ? SOCIAL_CONFIG[platform].hosts : host ? [host] : []).forEach((h) => this.skippedHosts.add(h));
    const keep = (q: Task[]) => q.filter((t) => !this.openRefusal(taskUrl(t)));
    this.searches = keep(this.searches);
    this.posts = keep(this.posts);
    this.profiles = keep(this.profiles);
    if (action === "login" && platform) {
      await setConnection(this.userId, platform, "expired").catch(() => {});
      this.notice = `Your ${SOCIAL_CONFIG[platform].label} sign-in expired. Reconnect it on the Connect socials page.`;
    }
    return "timeout";
  }

  private async stopRequested() {
    const [row] = await db.select({ stop: leadRuns.stopRequested }).from(leadRuns).where(eq(leadRuns.id, this.runId)).limit(1);
    return !row || row.stop;
  }
}

/** Dedupe key for a stored post URL (per-commenter "#by-" URLs keep their suffix). */
function postKeyOf(url: string) {
  const i = url.indexOf("#by-");
  return i === -1 ? normalizeUrl(url) : `${normalizeUrl(url.slice(0, i))}${url.slice(i).toLowerCase()}`;
}

/** X: https://x.com/<user>/status/<id> → https://x.com/<user>. */
function authorProfileFromPost(postUrl: string): string | null {
  try {
    const u = new URL(postUrl);
    const m = u.pathname.match(/^\/([A-Za-z0-9_]{1,15})\/status\/\d+/);
    if (m && /(^|\.)(x|twitter)\.com$/.test(u.hostname)) return `https://x.com/${m[1]}`;
  } catch {}
  return null;
}

function taskUrl(t: Task) {
  return t.kind === "search" ? t.search.url : t.kind === "postClick" ? t.resultsUrl : t.url;
}

/** URLs saved for the user: old.reddit.com (used for reading) → www.reddit.com. */
function publicUrl(url: string | null): string | null {
  if (!url) return null;
  return url.replace(/^https?:\/\/(old|np)\.reddit\.com\//i, "https://www.reddit.com/");
}
