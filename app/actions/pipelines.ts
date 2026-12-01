"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, pipelines, businesses, leads, outreachLogs, type Pipeline } from "@/db";
import { getDbUser } from "@/lib/businesses";

const pipelineSchema = z.object({
  id: z.string().uuid().optional(),
  businessId: z.string().uuid(),
  name: z.string().trim().min(1).max(100),
  enabled: z.boolean().default(true),
  minScore: z.coerce.number().int().min(0).max(100).default(80),
  mode: z.enum(["human_in_loop", "autopilot"]).default("human_in_loop"),
  channels: z.array(z.string()).default([]),
  emailSubjectTemplate: z.string().trim().optional().nullable(),
  emailBodyTemplate: z.string().trim().optional().nullable(),
  followUpEnabled: z.boolean().default(false),
  followUpDelayDays: z.coerce.number().int().min(1).max(30).default(3),
  followUpSubjectTemplate: z.string().trim().optional().nullable(),
  followUpBodyTemplate: z.string().trim().optional().nullable(),
});

export async function getPipelinesAction(businessId: string): Promise<{ pipelines: Pipeline[]; error?: string }> {
  const user = await getDbUser();
  if (!user) return { pipelines: [], error: "Unauthorized" };

  try {
    const biz = await db.query.businesses.findFirst({
      where: and(eq(businesses.id, businessId), eq(businesses.userId, user.id)),
    });
    if (!biz) return { pipelines: [], error: "Business not found" };

    const list = await db
      .select()
      .from(pipelines)
      .where(eq(pipelines.businessId, businessId))
      .orderBy(pipelines.createdAt);
    return { pipelines: list };
  } catch (err) {
    return { pipelines: [], error: (err as Error).message };
  }
}

export async function savePipelineAction(
  data: z.infer<typeof pipelineSchema>
): Promise<{ success: boolean; id?: string; error?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };

  const parsed = pipelineSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid configuration" };
  }

  const {
    id,
    businessId,
    name,
    enabled,
    minScore,
    mode,
    channels,
    emailSubjectTemplate,
    emailBodyTemplate,
    followUpEnabled,
    followUpDelayDays,
    followUpSubjectTemplate,
    followUpBodyTemplate,
  } = parsed.data;

  // Verify ownership of business
  const biz = await db.query.businesses.findFirst({
    where: and(eq(businesses.id, businessId), eq(businesses.userId, user.id)),
  });
  if (!biz) return { success: false, error: "Business not found" };

  try {
    if (id) {
      const [existing] = await db
        .select()
        .from(pipelines)
        .where(and(eq(pipelines.id, id), eq(pipelines.businessId, businessId)));
      if (!existing) return { success: false, error: "Pipeline not found" };

      await db
        .update(pipelines)
        .set({
          name,
          enabled,
          minScore,
          mode,
          channels,
          emailSubjectTemplate: emailSubjectTemplate || null,
          emailBodyTemplate: emailBodyTemplate || null,
          followUpEnabled,
          followUpDelayDays,
          followUpSubjectTemplate: followUpSubjectTemplate || null,
          followUpBodyTemplate: followUpBodyTemplate || null,
        })
        .where(eq(pipelines.id, id));

      revalidatePath("/pipelines");
      return { success: true, id };
    }

    const [created] = await db
      .insert(pipelines)
      .values({
        businessId,
        name,
        enabled,
        minScore,
        mode,
        channels,
        emailSubjectTemplate: emailSubjectTemplate || null,
        emailBodyTemplate: emailBodyTemplate || null,
        followUpEnabled,
        followUpDelayDays,
        followUpSubjectTemplate: followUpSubjectTemplate || null,
        followUpBodyTemplate: followUpBodyTemplate || null,
      })
      .returning({ id: pipelines.id });

    revalidatePath("/pipelines");
    return { success: true, id: created.id };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

export type PipelineMetrics = {
  pipelineId: string;
  sentCount: number;
  repliedCount: number;
  replyRate: number;
};

export async function getPipelineMetricsAction(businessId: string): Promise<{
  metrics: Record<string, PipelineMetrics>;
  summary: { totalSent: number; totalReplied: number; avgReplyRate: number };
  error?: string;
}> {
  const user = await getDbUser();
  if (!user) {
    return {
      metrics: {},
      summary: { totalSent: 0, totalReplied: 0, avgReplyRate: 0 },
      error: "Unauthorized",
    };
  }

  try {
    const biz = await db.query.businesses.findFirst({
      where: and(eq(businesses.id, businessId), eq(businesses.userId, user.id)),
    });
    if (!biz) {
      return {
        metrics: {},
        summary: { totalSent: 0, totalReplied: 0, avgReplyRate: 0 },
        error: "Business not found",
      };
    }

    const logs = await db
      .select({
        id: outreachLogs.id,
        pipelineId: outreachLogs.pipelineId,
        status: outreachLogs.status,
      })
      .from(outreachLogs)
      .innerJoin(leads, eq(outreachLogs.leadId, leads.id))
      .where(eq(leads.businessId, businessId));

    const metrics: Record<string, PipelineMetrics> = {};
    let totalSent = 0;
    let totalReplied = 0;

    for (const log of logs) {
      if (!log.pipelineId) continue;
      if (!metrics[log.pipelineId]) {
        metrics[log.pipelineId] = {
          pipelineId: log.pipelineId,
          sentCount: 0,
          repliedCount: 0,
          replyRate: 0,
        };
      }

      if (log.status === "sent" || log.status === "replied") {
        metrics[log.pipelineId].sentCount++;
        totalSent++;
      }
      if (log.status === "replied") {
        metrics[log.pipelineId].repliedCount++;
        totalReplied++;
      }
    }

    for (const m of Object.values(metrics)) {
      m.replyRate = m.sentCount > 0 ? Math.round((m.repliedCount / m.sentCount) * 100) : 0;
    }

    const avgReplyRate = totalSent > 0 ? Math.round((totalReplied / totalSent) * 100) : 0;

    return {
      metrics,
      summary: { totalSent, totalReplied, avgReplyRate },
    };
  } catch (err) {
    return {
      metrics: {},
      summary: { totalSent: 0, totalReplied: 0, avgReplyRate: 0 },
      error: (err as Error).message,
    };
  }
}

export async function deletePipelineAction(id: string): Promise<{ success: boolean; error?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };

  try {
    const ownedBusinesses = db
      .select({ id: businesses.id })
      .from(businesses)
      .where(eq(businesses.userId, user.id));

    const [deleted] = await db
      .delete(pipelines)
      .where(and(eq(pipelines.id, id), inArray(pipelines.businessId, ownedBusinesses)))
      .returning({ id: pipelines.id });

    if (!deleted) return { success: false, error: "Pipeline not found" };

    revalidatePath("/pipelines");
    return { success: true };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

export async function triggerPipelineDripAction(businessId: string) {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };

  const biz = await db.query.businesses.findFirst({
    where: and(eq(businesses.id, businessId), eq(businesses.userId, user.id)),
  });
  if (!biz) return { success: false, error: "Business not found" };

  try {
    const { executePipelineDrip } = await import("@/lib/pipelines/drip");
    const result = await executePipelineDrip(businessId);
    revalidatePath("/pipelines");
    revalidatePath("/leads");
    return { success: true, result };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}
