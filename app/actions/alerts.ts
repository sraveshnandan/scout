"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, leadAlerts, type LeadAlert, type WebhookType } from "@/db";
import { getDbUser } from "@/lib/businesses";
import { isSafeWebhookUrl, sendTestAlert } from "@/lib/alerts/webhook";

const alertInputSchema = z.object({
  id: z.string().uuid().optional(),
  businessId: z.string().uuid().nullable().optional(),
  webhookUrl: z.string().url().trim(),
  webhookType: z.enum(["slack", "discord", "generic"]).default("generic"),
  minScore: z.coerce.number().int().min(0).max(100).default(80),
  notifyOnEmailFound: z.boolean().default(true),
  enabled: z.boolean().default(true),
});

export async function getAlertsAction(): Promise<{ alerts: LeadAlert[]; error?: string }> {
  const user = await getDbUser();
  if (!user) return { alerts: [], error: "Unauthorized" };

  try {
    const alerts = await db
      .select()
      .from(leadAlerts)
      .where(eq(leadAlerts.userId, user.id))
      .orderBy(leadAlerts.createdAt);

    return { alerts };
  } catch (err) {
    return { alerts: [], error: (err as Error).message || "Failed to load alerts" };
  }
}

export async function saveAlertAction(input: z.infer<typeof alertInputSchema>): Promise<{
  success: boolean;
  alert?: LeadAlert;
  error?: string;
}> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };

  const parsed = alertInputSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid input data" };
  }

  const { id, businessId, webhookUrl, webhookType, minScore, notifyOnEmailFound, enabled } = parsed.data;

  if (!isSafeWebhookUrl(webhookUrl)) {
    return { success: false, error: "Invalid webhook URL or restricted IP address." };
  }

  try {
    if (id) {
      const [existing] = await db
        .select()
        .from(leadAlerts)
        .where(and(eq(leadAlerts.id, id), eq(leadAlerts.userId, user.id)))
        .limit(1);

      if (!existing) return { success: false, error: "Alert configuration not found." };

      const [updated] = await db
        .update(leadAlerts)
        .set({
          businessId: businessId ?? null,
          webhookUrl,
          webhookType,
          minScore,
          notifyOnEmailFound,
          enabled,
          updatedAt: new Date(),
        })
        .where(eq(leadAlerts.id, id))
        .returning();

      revalidatePath("/alerts");
      return { success: true, alert: updated };
    }

    const [created] = await db
      .insert(leadAlerts)
      .values({
        userId: user.id,
        businessId: businessId ?? null,
        webhookUrl,
        webhookType,
        minScore,
        notifyOnEmailFound,
        enabled,
      })
      .returning();

    revalidatePath("/alerts");
    return { success: true, alert: created };
  } catch (err) {
    return { success: false, error: (err as Error).message || "Database write failed" };
  }
}

export async function deleteAlertAction(alertId: string): Promise<{ success: boolean; error?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };

  try {
    await db
      .delete(leadAlerts)
      .where(and(eq(leadAlerts.id, alertId), eq(leadAlerts.userId, user.id)));

    revalidatePath("/alerts");
    return { success: true };
  } catch (err) {
    return { success: false, error: (err as Error).message || "Failed to delete alert" };
  }
}

export async function testAlertAction(
  webhookUrl: string,
  webhookType?: WebhookType
): Promise<{ success: boolean; status?: number; error?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };

  return sendTestAlert(webhookUrl, webhookType);
}
