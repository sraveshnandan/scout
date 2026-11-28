import "server-only";
import { and, count, eq, gte, inArray, lt, sql, type SQL } from "drizzle-orm";
import { db, leadRuns, users, type User } from "@/db";

export const PLANS = {
  free: { name: "Free", runsPerDay: 2, leadsPerRun: 5, activeSchedules: 0 },
  pro: { name: "Pro", runsPerDay: 10, leadsPerRun: null, activeSchedules: 5 },
} as const;

export type Plan = keyof typeof PLANS;
export type PlanTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

const configuredCeiling = Number(process.env.PRO_MAX_LEADS_PER_RUN);
export const PRO_MAX_LEADS_PER_RUN =
  Number.isSafeInteger(configuredCeiling) && configuredCeiling > 0 ? configuredCeiling : 100;

export type Usage = {
  plan: Plan;
  runsUsed: number;
  runsLimit: number;
  runsRemaining: number;
  resetsAt: string;
  leadsPerRunLimit: number | null;
};

export const getPlan = (user: Pick<User, "plan">) => user.plan;
export const leadCapFor = (plan: Plan) => PLANS[plan].leadsPerRun;
export const canUseSchedules = (plan: Plan) => PLANS[plan].activeSchedules > 0;
export const freeCapNotice = (cap: number) => `Free plan shows ${cap} leads per search. Upgrade to Pro for unlimited leads.`;

export async function lockLeadQuota(tx: PlanTransaction, userId: number) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('lead-quota:' || ${String(userId)}))`);
}

const STALE_LEAD_RUN_MS = 7 * 60_000;

export async function expireStaleLeadRuns(
  scope: SQL,
  connection: typeof db | PlanTransaction = db,
  now = new Date()
) {
  await connection.update(leadRuns).set({
    status: "failed",
    error: "The run stopped unexpectedly (timed out). Please try again.",
    thinking: null,
    finishedAt: now,
  }).where(and(
    scope,
    inArray(leadRuns.status, ["queued", "running"]),
    sql`coalesce(${leadRuns.startedAt}, ${leadRuns.createdAt}) < ${new Date(now.getTime() - STALE_LEAD_RUN_MS).toISOString()}::timestamp`
  ));
}

export async function getUsage(userId: number, connection: typeof db | PlanTransaction = db, now = new Date()): Promise<Usage> {
  const start = new Date(now);
  start.setUTCHours(0, 0, 0, 0);
  const reset = new Date(start);
  reset.setUTCDate(reset.getUTCDate() + 1);
  await expireStaleLeadRuns(eq(leadRuns.userId, userId), connection, now);
  const [result] = await connection.select({
    plan: users.plan,
    runsUsed: count(leadRuns.id),
  }).from(users).leftJoin(leadRuns, and(
    eq(leadRuns.userId, users.id),
    gte(leadRuns.createdAt, start),
    lt(leadRuns.createdAt, reset),
    inArray(leadRuns.status, ["queued", "running", "succeeded"])
  )).where(eq(users.id, userId)).groupBy(users.id);
  if (!result) throw new Error("User not found.");

  const plan = getPlan(result);
  const runsLimit = PLANS[plan].runsPerDay;
  return {
    plan,
    runsUsed: result.runsUsed,
    runsLimit,
    runsRemaining: Math.max(0, runsLimit - result.runsUsed),
    resetsAt: reset.toISOString(),
    leadsPerRunLimit: leadCapFor(plan),
  };
}

export async function canStartRun(userId: number, connection?: PlanTransaction, now?: Date) {
  const usage = await getUsage(userId, connection, now);
  return { allowed: usage.runsRemaining > 0, usage };
}

export function quotaMessage(usage: Usage) {
  const minutes = Math.max(1, Math.ceil((Date.parse(usage.resetsAt) - Date.now()) / 60_000));
  const hours = Math.floor(minutes / 60);
  const time = hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
  const upgrade = usage.plan === "free" ? ` Upgrade to Pro for ${PLANS.pro.runsPerDay} a day.` : "";
  return `You've used ${usage.runsUsed} of ${usage.runsLimit} ${usage.plan} searches today. Resets in ${time}.${upgrade}`;
}
