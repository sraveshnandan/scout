import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { computers, db, socialConnections, type SocialPlatform, type SocialStatus } from "@/db";
import type { PlanTransaction } from "@/lib/plans";
import * as client from "@/lib/computer/client";

/** The user's computer row (null if they never started one). */
export async function getComputerRow(userId: number, connection: typeof db | PlanTransaction = db) {
  const [row] = await connection.select().from(computers).where(eq(computers.userId, userId)).limit(1);
  return row ?? null;
}

/** Starts (or creates) the user's single computer and records it. */
export async function startUserComputer(userId: number, opts?: { waitMs?: number }) {
  const info = await client.getOrStartComputer(userId, opts);
  await db
    .insert(computers)
    .values({ userId, computerId: info.id, state: info.state, lastUsedAt: new Date() })
    .onConflictDoUpdate({ target: computers.userId, set: { computerId: info.id, state: info.state, lastUsedAt: new Date() } });
  return info;
}

export async function setComputerState(userId: number, state: string) {
  await db.update(computers).set({ state }).where(eq(computers.userId, userId));
}

/** Refreshes the stored state from CloudHike (falls back to the stored one on errors). */
export async function refreshComputerState(userId: number) {
  const row = await getComputerRow(userId);
  if (!row) return null;
  try {
    const state = await client.getState(row.computerId);
    if (state !== row.state) await setComputerState(userId, state);
    return { ...row, state };
  } catch {
    return row;
  }
}

/** Heartbeat from the Connect page — while recent, a finishing deep run leaves the computer running. */
export async function markComputerViewed(userId: number) {
  await db.update(computers).set({ lastViewedAt: new Date() }).where(eq(computers.userId, userId));
}

export async function isComputerBeingViewed(userId: number, withinMs = 60_000) {
  const row = await getComputerRow(userId);
  return !!row?.lastViewedAt && Date.now() - row.lastViewedAt.getTime() < withinMs;
}

/** Stops the user's computer (files and sign-ins are kept; nothing is charged while stopped). */
export async function stopUserComputer(userId: number) {
  const row = await getComputerRow(userId);
  if (!row) return;
  await client.stop(row.computerId);
  await setComputerState(userId, "stopped");
}

/* ---------- Social connections ---------- */

export async function listConnections(userId: number) {
  return db.select().from(socialConnections).where(eq(socialConnections.userId, userId));
}

export async function connectedPlatforms(userId: number, connection: typeof db | PlanTransaction = db): Promise<SocialPlatform[]> {
  const rows = await connection
    .select({ platform: socialConnections.platform })
    .from(socialConnections)
    .where(and(eq(socialConnections.userId, userId), eq(socialConnections.status, "connected")));
  return rows.map((r) => r.platform);
}

export async function setConnection(
  userId: number,
  platform: SocialPlatform,
  status: SocialStatus,
  extra: { accountHandle?: string | null; verified?: boolean } = {}
) {
  const set = {
    status,
    ...(extra.accountHandle !== undefined ? { accountHandle: extra.accountHandle } : {}),
    ...(extra.verified ? { lastVerifiedAt: sql`now()` } : {}),
  };
  await db
    .insert(socialConnections)
    .values({ userId, platform, status, accountHandle: extra.accountHandle ?? null, lastVerifiedAt: extra.verified ? new Date() : null })
    .onConflictDoUpdate({ target: [socialConnections.userId, socialConnections.platform], set });
}

/* ---------- Route helpers ---------- */

/** Turns any error into a JSON response with a user-facing message (never leaks the API key or URLs). */
export function computerErrorResponse(err: unknown) {
  if (err instanceof client.ComputerError) {
    const status = err.status === 402 || err.status === 403 || err.status === 409 ? err.status : err.status === 500 ? 500 : 502;
    return Response.json({ error: err.userMessage }, { status });
  }
  console.error("[computer] request failed:", err);
  return Response.json({ error: "Something went wrong with the cloud computer. Please try again." }, { status: 500 });
}

/** The user's computer, only if it is running right now. */
export async function getRunningComputer(userId: number) {
  const row = await refreshComputerState(userId);
  return row && row.state === "running" ? row : null;
}
