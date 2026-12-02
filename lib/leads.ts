import "server-only";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { businesses, db, leadRuns, leads, leadSchedules, users, type Lead, type LeadPlatform, type LeadRun, type LeadRunMode } from "@/db";
import {
  canStartRun, canUseSchedules, expireStaleLeadRuns, getPlan, leadCapFor, lockLeadQuota,
  PRO_MAX_LEADS_PER_RUN, type PlanTransaction,
} from "@/lib/plans";
import { MAX_COMPUTER_TURNS, RUN_BUDGET_MS } from "@/lib/ai/lead-common";
import { TtlCache } from "@/lib/cache";
import { generateMockLeads, mockLeadsEnabled } from "@/lib/mock-leads";

/** TEMPORARY: sample leads tailored to this business, used while it has no real leads. */
async function mockLeadsFor(businessId: string): Promise<Lead[]> {
  if (!mockLeadsEnabled) return [];
  const [business] = await db
    .select({
      id: businesses.id,
      name: businesses.name,
      industry: businesses.industry,
      features: businesses.features,
      targetAudience: businesses.targetAudience,
      idealCustomerProfile: businesses.idealCustomerProfile,
      keywords: businesses.keywords,
      competitors: businesses.competitors,
      plan: users.plan,
    })
    .from(businesses)
    .innerJoin(users, eq(users.id, businesses.userId))
    .where(eq(businesses.id, businessId))
    .limit(1);
  return business ? generateMockLeads(business, leadCapFor(getPlan(business)) ?? PRO_MAX_LEADS_PER_RUN) : [];
}

export const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The business, if it belongs to this user. */
export async function getOwnedBusiness(userId: number, businessId: string | null | undefined) {
  if (typeof businessId !== "string" || !uuidRe.test(businessId)) return null;
  const [row] = await db
    .select({ id: businesses.id, name: businesses.name, status: businesses.status })
    .from(businesses)
    .where(and(eq(businesses.id, businessId), eq(businesses.userId, userId)))
    .limit(1);
  return row ?? null;
}

export type LeadPreview = Pick<
  Lead,
  "id" | "platform" | "personName" | "username" | "role" | "company" | "reason" | "score" | "email" | "postUrl"
>;

const previewColumns = {
  id: leads.id,
  platform: leads.platform,
  personName: leads.personName,
  username: leads.username,
  role: leads.role,
  company: leads.company,
  reason: leads.reason,
  score: leads.score,
  email: leads.email,
  postUrl: leads.postUrl,
};

/** What the browser needs to show a run's status (plus the top 3 leads once it succeeded). */
export type RunStatus = Pick<
  LeadRun,
  | "id"
  | "businessId"
  | "status"
  | "currentStep"
  | "thinking"
  | "progress"
  | "leadsFound"
  | "hotLeads"
  | "emailsFound"
  | "error"
  | "sources"
  | "mode"
  | "needsHuman"
  | "humanReason"
  | "humanAction"
  | "turns"
  | "notice"
  | "leadCap"
  | "trigger"
> & {
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  /** When the run's 5-minute budget ends (for the "2:41 left" countdown). */
  deadlineAt: string | null;
  maxTurns: number;
  /** Deep run in phase 2: the cloud computer is being driven right now (shows the live preview). */
  computerLive: boolean;
  topLeads: LeadPreview[];
  /** Leads per source, once the run finished. */
  split: { web: number; computer: number } | null;
};

async function toRunStatus(run: LeadRun): Promise<RunStatus> {
  const done = run.status === "succeeded";
  const [topLeads, splitRows] = done
    ? await Promise.all([
        db.select(previewColumns).from(leads).where(eq(leads.runId, run.id)).orderBy(desc(leads.score)).limit(3),
        db.select({ source: leads.source, n: count() }).from(leads).where(eq(leads.runId, run.id)).groupBy(leads.source),
      ])
    : [[], []];
  return {
    id: run.id,
    businessId: run.businessId,
    status: run.status,
    currentStep: run.currentStep,
    thinking: run.thinking,
    progress: run.progress,
    leadsFound: run.leadsFound,
    hotLeads: run.hotLeads,
    emailsFound: run.emailsFound,
    error: run.error,
    sources: run.sources,
    mode: run.mode,
    needsHuman: run.needsHuman,
    humanReason: run.humanReason,
    humanAction: run.humanAction,
    turns: run.turns,
    notice: run.notice,
    leadCap: run.leadCap,
    trigger: run.trigger,
    createdAt: run.createdAt.toISOString(),
    startedAt: run.startedAt?.toISOString() ?? null,
    finishedAt: run.finishedAt?.toISOString() ?? null,
    deadlineAt: run.startedAt ? new Date(run.startedAt.getTime() + RUN_BUDGET_MS).toISOString() : null,
    maxTurns: MAX_COMPUTER_TURNS,
    computerLive: run.status === "running" && run.mode === "deep" && !!run.computerId,
    topLeads,
    split: done
      ? {
          web: splitRows.find((r) => r.source === "web")?.n ?? 0,
          computer: splitRows.find((r) => r.source === "computer")?.n ?? 0,
        }
      : null,
  };
}

/** A run, only if its business belongs to this user. */
export async function getRunForUser(userId: number, runId: string) {
  if (!uuidRe.test(runId)) return null;
  const [row] = await db
    .select({ run: leadRuns })
    .from(leadRuns)
    .innerJoin(businesses, eq(businesses.id, leadRuns.businessId))
    .where(and(eq(leadRuns.id, runId), eq(businesses.userId, userId)))
    .limit(1);
  return row ? toRunStatus(row.run) : null;
}

/** The raw run row (with its business owner check) — server-side only, never sent as-is. */
export async function getOwnedRunRow(userId: number, runId: string) {
  if (!uuidRe.test(runId)) return null;
  const [row] = await db
    .select({ run: leadRuns })
    .from(leadRuns)
    .innerJoin(businesses, eq(businesses.id, leadRuns.businessId))
    .where(and(eq(leadRuns.id, runId), eq(businesses.userId, userId)))
    .limit(1);
  return row?.run ?? null;
}

export async function getLatestRun(businessId: string) {
  await expireStaleLeadRuns(eq(leadRuns.businessId, businessId));
  const [run] = await db
    .select()
    .from(leadRuns)
    .where(eq(leadRuns.businessId, businessId))
    .orderBy(desc(leadRuns.createdAt))
    .limit(1);
  return run ? toRunStatus(run) : null;
}

export async function getActiveRun(businessId: string, connection: typeof db | PlanTransaction = db) {
  await expireStaleLeadRuns(eq(leadRuns.businessId, businessId), connection);
  const [run] = await connection
    .select()
    .from(leadRuns)
    .where(and(eq(leadRuns.businessId, businessId), inArray(leadRuns.status, ["queued", "running"])))
    .orderBy(desc(leadRuns.createdAt))
    .limit(1);
  return run ?? null;
}

type CreateRunInput = {
  userId: number;
  businessId: string;
  mode: LeadRunMode;
  notice?: string;
} & ({ trigger: "manual"; scheduleId?: never } | { trigger: "schedule"; scheduleId: string });

export async function createLeadRun(input: CreateRunInput, transaction?: PlanTransaction) {
  const create = async (tx: PlanTransaction) => {
    const { userId, businessId, mode, trigger, scheduleId, notice } = input;
    await lockLeadQuota(tx, userId);
    const [business] = await tx.select({ status: businesses.status }).from(businesses)
      .where(and(eq(businesses.id, businessId), eq(businesses.userId, userId)));
    if (!business) return { kind: "missing" } as const;
    if (business.status !== "ready") return { kind: "not_ready" } as const;
    if (trigger === "schedule") {
      const [schedule] = await tx.select({ id: leadSchedules.id }).from(leadSchedules).where(and(
        eq(leadSchedules.id, scheduleId), eq(leadSchedules.userId, userId),
        eq(leadSchedules.businessId, businessId), eq(leadSchedules.enabled, true)
      ));
      if (!schedule) return { kind: "missing" } as const;
    }
    const active = await getActiveRun(businessId, tx);
    if (active) return { kind: "active", runId: active.id } as const;

    const now = new Date();
    const { allowed, usage } = await canStartRun(userId, tx, now);
    if (trigger === "schedule" && !canUseSchedules(usage.plan)) return { kind: "forbidden" } as const;
    if (!allowed) return { kind: "quota", usage } as const;
    const [run] = await tx.insert(leadRuns).values({
      userId, businessId, mode, trigger, scheduleId, notice, createdAt: now,
      leadCap: leadCapFor(usage.plan), currentStep: "Queued", thinking: "Getting ready…",
    }).returning({ id: leadRuns.id });
    return { kind: "created", runId: run.id } as const;
  };
  return transaction ? create(transaction) : db.transaction(create);
}

export async function listBusinessRuns(userId: number, businessId: string) {
  return db.select({
    id: leadRuns.id, status: leadRuns.status, trigger: leadRuns.trigger, mode: leadRuns.mode,
    leadsFound: leadRuns.leadsFound, createdAt: leadRuns.createdAt,
  }).from(leadRuns).innerJoin(businesses, eq(businesses.id, leadRuns.businessId))
    .where(and(eq(leadRuns.businessId, businessId), eq(businesses.userId, userId)))
    .orderBy(desc(leadRuns.createdAt)).limit(10);
}

/* ---------- Dashboard ---------- */

export type DashboardData = {
  hasRuns: boolean;
  stats: { leadsFound: number; hotLeads: number; emailsFound: number; contacted: number };
  perDay: { date: string; label: string; leads: number }[];
  perPlatform: { platform: LeadPlatform; count: number; percent: number }[];
  recent: LeadPreview[];
};

const dashboardCache = new TtlCache<DashboardData>(15_000, 1000);
const leadsListCache = new TtlCache<Lead[]>(15_000, 1000);

export function invalidateLeadCache(businessId?: string) {
  if (businessId) {
    dashboardCache.del(businessId);
    leadsListCache.del(businessId);
  } else {
    dashboardCache.clear();
    leadsListCache.clear();
  }
}

export async function getDashboardData(businessId: string): Promise<DashboardData> {
  const cached = dashboardCache.get(businessId);
  if (cached) return cached;

  const where = eq(leads.businessId, businessId);
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - 6);

  // Consolidated from 5 parallel queries down to 2 queries (leads + runCount).
  const [leadRows, [runCount]] = await Promise.all([
    db
      .select({
        ...previewColumns,
        status: leads.status,
        createdAt: leads.createdAt,
      })
      .from(leads)
      .where(where)
      .orderBy(desc(leads.createdAt), desc(leads.score)),
    db.select({ n: count() }).from(leadRuns).where(eq(leadRuns.businessId, businessId)),
  ]);

  // Bucket by local calendar day on the server.
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(since);
    d.setDate(since.getDate() + i);
    return d;
  });
  const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

  const total = leadRows.length;
  if (!total) {
    const mock = await mockLeadsFor(businessId);
    if (mock.length) {
      const result = dashboardFromLeads(mock, days, key);
      dashboardCache.set(businessId, result);
      return result;
    }
  }

  let hotLeads = 0;
  let emailsFound = 0;
  let contacted = 0;
  const counts = new Map<string, number>();
  const platformCounts = new Map<LeadPlatform, number>();

  for (const row of leadRows) {
    if (row.score >= 80) hotLeads++;
    if (row.email) emailsFound++;
    if (row.status === "contacted" || row.status === "replied") contacted++;
    if (row.createdAt >= since) {
      const k = key(row.createdAt);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    platformCounts.set(row.platform, (platformCounts.get(row.platform) ?? 0) + 1);
  }

  const platforms = [...platformCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([platform, pCount]) => ({
      platform,
      count: pCount,
      percent: total ? Math.round((pCount / total) * 100) : 0,
    }));

  const recent: LeadPreview[] = leadRows.slice(0, 5).map((r) => ({
    id: r.id,
    platform: r.platform,
    personName: r.personName,
    username: r.username,
    role: r.role,
    company: r.company,
    reason: r.reason,
    score: r.score,
    email: r.email,
    postUrl: r.postUrl,
  }));

  const result: DashboardData = {
    hasRuns: (runCount?.n ?? 0) > 0,
    stats: {
      leadsFound: total,
      hotLeads,
      emailsFound,
      contacted,
    },
    perDay: days.map((d) => ({
      date: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString("en-US", { weekday: "short" }),
      leads: counts.get(key(d)) ?? 0,
    })),
    perPlatform: platforms,
    recent,
  };

  dashboardCache.set(businessId, result);
  return result;
}

function dashboardFromLeads(rows: Lead[], days: Date[], key: (d: Date) => string): DashboardData {
  const perDay = new Map<string, number>();
  const perPlatform = new Map<LeadPlatform, number>();
  for (const l of rows) {
    perDay.set(key(l.createdAt), (perDay.get(key(l.createdAt)) ?? 0) + 1);
    perPlatform.set(l.platform, (perPlatform.get(l.platform) ?? 0) + 1);
  }
  const pick = (l: Lead): LeadPreview => ({
    id: l.id,
    platform: l.platform,
    personName: l.personName,
    username: l.username,
    role: l.role,
    company: l.company,
    reason: l.reason,
    score: l.score,
    email: l.email,
    postUrl: l.postUrl,
  });
  return {
    hasRuns: true,
    stats: {
      leadsFound: rows.length,
      hotLeads: rows.filter((l) => l.score >= 80).length,
      emailsFound: rows.filter((l) => l.email).length,
      contacted: rows.filter((l) => l.status === "contacted" || l.status === "replied").length,
    },
    perDay: days.map((d) => ({
      date: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString("en-US", { weekday: "short" }),
      leads: perDay.get(key(d)) ?? 0,
    })),
    perPlatform: [...perPlatform]
      .sort((a, b) => b[1] - a[1])
      .map(([platform, count]) => ({ platform, count, percent: Math.round((count / rows.length) * 100) })),
    recent: [...rows].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 5).map(pick),
  };
}

export async function listLeads(businessId: string) {
  const cached = leadsListCache.get(businessId);
  if (cached) return cached;
  const rows = await db.select().from(leads).where(eq(leads.businessId, businessId)).orderBy(desc(leads.score), desc(leads.createdAt)).limit(500);
  const result = rows.length ? rows : await mockLeadsFor(businessId);
  leadsListCache.set(businessId, result);
  return result;
}

export async function listLeadsForRun(userId: number, runId: string) {
  const rows = await db.select({ lead: leads }).from(leads)
    .innerJoin(businesses, eq(businesses.id, leads.businessId))
    .where(and(eq(leads.runId, runId), eq(businesses.userId, userId)))
    .orderBy(desc(leads.score));
  return rows.map(({ lead }) => lead);
}
