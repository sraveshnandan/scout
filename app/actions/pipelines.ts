"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, pipelines, businesses, type Pipeline } from "@/db";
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

  const { id, businessId, name, enabled, minScore, mode, channels, emailSubjectTemplate, emailBodyTemplate } = parsed.data;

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
      })
      .returning({ id: pipelines.id });

    revalidatePath("/pipelines");
    return { success: true, id: created.id };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

export async function deletePipelineAction(id: string): Promise<{ success: boolean; error?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };

  try {
    await db.delete(pipelines).where(eq(pipelines.id, id));
    revalidatePath("/pipelines");
    return { success: true };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}
