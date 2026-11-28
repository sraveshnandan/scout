"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, integrations, type Integration } from "@/db";
import { getDbUser } from "@/lib/businesses";
import { testTelegramConnection } from "@/lib/integrations/telegram";
import { sendTestAlert } from "@/lib/alerts/webhook";

const integrationSchema = z.object({
  id: z.string().uuid().optional(),
  provider: z.string().trim().min(1),
  category: z.string().trim().min(1),
  enabled: z.boolean().default(true),
  config: z.record(z.string(), z.unknown()),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export async function getIntegrationsAction(): Promise<{ integrations: Integration[]; error?: string }> {
  const user = await getDbUser();
  if (!user) return { integrations: [], error: "Unauthorized" };

  try {
    const list = await db
      .select()
      .from(integrations)
      .where(eq(integrations.userId, user.id))
      .orderBy(integrations.createdAt);
    return { integrations: list };
  } catch (err) {
    return { integrations: [], error: (err as Error).message };
  }
}

export async function saveIntegrationAction(
  data: z.infer<typeof integrationSchema>
): Promise<{ success: boolean; id?: string; error?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };

  const parsed = integrationSchema.safeParse(data);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid configuration" };
  }

  const { id, provider, category, enabled, config, metadata } = parsed.data;

  try {
    if (id) {
      const [existing] = await db
        .select()
        .from(integrations)
        .where(and(eq(integrations.id, id), eq(integrations.userId, user.id)));
      if (!existing) return { success: false, error: "Integration not found" };

      await db
        .update(integrations)
        .set({
          provider,
          category,
          enabled,
          config,
          metadata: metadata ?? {},
        })
        .where(eq(integrations.id, id));

      revalidatePath("/marketplace");
      return { success: true, id };
    }

    const [created] = await db
      .insert(integrations)
      .values({
        userId: user.id,
        provider,
        category,
        enabled,
        config,
        metadata: metadata ?? {},
      })
      .returning({ id: integrations.id });

    revalidatePath("/marketplace");
    return { success: true, id: created.id };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

export async function deleteIntegrationAction(id: string): Promise<{ success: boolean; error?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };

  try {
    await db
      .delete(integrations)
      .where(and(eq(integrations.id, id), eq(integrations.userId, user.id)));
    revalidatePath("/marketplace");
    return { success: true };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

export async function testIntegrationAction(
  provider: string,
  config: Record<string, unknown>
): Promise<{ success: boolean; message?: string; error?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };

  if (provider === "telegram") {
    const botToken = String(config.botToken ?? "").trim();
    const chatId = String(config.chatId ?? "").trim();
    if (!botToken || !chatId) {
      return { success: false, error: "Bot token and Chat ID are required." };
    }
    const res = await testTelegramConnection(botToken, chatId);
    if (!res.ok) return { success: false, error: res.error || "Connection test failed." };
    return { success: true, message: "Telegram test message sent successfully!" };
  }

  if (provider === "slack" || provider === "discord") {
    const webhookUrl = String(config.webhookUrl ?? "").trim();
    if (!webhookUrl) return { success: false, error: "Webhook URL is required." };
    const res = await sendTestAlert(webhookUrl, provider as "slack" | "discord");
    if (!res.success) return { success: false, error: res.error || "Webhook ping failed." };
    return { success: true, message: `${provider === "slack" ? "Slack" : "Discord"} test notification sent!` };
  }

  return { success: true, message: "Configuration validated." };
}
