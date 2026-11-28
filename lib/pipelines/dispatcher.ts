import "server-only";

import { and, eq } from "drizzle-orm";
import { db, pipelines, integrations, outreachLogs, leads } from "@/db";
import { sendTelegramLeadAlert } from "@/lib/integrations/telegram";
import { sendCompanyEmail } from "@/lib/integrations/email";
import { resolveOutreachEmail } from "@/lib/pipelines/template";

export type PipelineLeadData = {
  id: string;
  businessId: string;
  userId?: number | null;
  personName?: string | null;
  username?: string | null;
  company?: string | null;
  role?: string | null;
  platform: string;
  score: number;
  intentScore: number;
  fitScore: number;
  reason?: string | null;
  postUrl: string;
  postExcerpt?: string | null;
  email?: string | null;
  drafts?: {
    replyComment?: string;
    directMessage?: string;
    coldEmail?: { subject: string; body: string } | null;
  } | null;
};

export async function dispatchPipelineActions(
  lead: PipelineLeadData,
  business: { id: string; name: string; website?: string | null }
): Promise<void> {
  if (!lead.userId) return;
  try {
    // 1. Fetch active pipelines matching this business and score threshold
    const activePipelines = await db
      .select()
      .from(pipelines)
      .where(and(eq(pipelines.businessId, business.id), eq(pipelines.enabled, true)));

    const matching = activePipelines.filter((p) => lead.score >= p.minScore);
    if (!matching.length) return;

    // 2. Fetch user's active integrations
    const userIntegrations = await db
      .select()
      .from(integrations)
      .where(and(eq(integrations.userId, lead.userId), eq(integrations.enabled, true)));

    const integrationByProvider = new Map(userIntegrations.map((i) => [i.provider, i]));

    for (const pipeline of matching) {
      const channels = pipeline.channels || [];

      // Channel A: Telegram Alert
      if (channels.includes("telegram")) {
        const tgIntegration = integrationByProvider.get("telegram");
        const cfg = tgIntegration?.config as { botToken?: string; chatId?: string } | undefined;
        if (cfg?.botToken && cfg?.chatId) {
          sendTelegramLeadAlert(cfg.botToken, cfg.chatId, {
            personName: lead.personName,
            username: lead.username,
            platform: lead.platform,
            score: lead.score,
            intentScore: lead.intentScore,
            fitScore: lead.fitScore,
            reason: lead.reason,
            postUrl: lead.postUrl,
            postExcerpt: lead.postExcerpt,
            email: lead.email,
            replyDraft: lead.drafts?.replyComment,
            businessName: business.name,
          }).catch((err) => console.warn("[pipeline:telegram] failed:", err));
        }
      }

      // Channel B: Email Outreach (Autonomous Auto-Pilot or Human Approval Queue)
      if (channels.includes("email") && lead.email) {
        const emailContent = resolveOutreachEmail(pipeline, lead, business);
        const isAutoPilot = pipeline.mode === "autopilot";
        const emailIntegration = integrationByProvider.get("resend") || integrationByProvider.get("sendgrid");
        const emailCfg = emailIntegration?.config as { apiKey?: string; fromName?: string; fromEmail?: string } | undefined;

        // Log outreach draft or pending send
        const [outreachLog] = await db
          .insert(outreachLogs)
          .values({
            leadId: lead.id,
            pipelineId: pipeline.id,
            channel: "email",
            status: isAutoPilot && emailCfg?.apiKey ? "sent" : "drafted",
            subject: emailContent.subject,
            body: emailContent.body,
            recipient: lead.email,
            sentAt: isAutoPilot && emailCfg?.apiKey ? new Date() : null,
          })
          .returning({ id: outreachLogs.id });

        // If Auto-Pilot is enabled and email provider is configured, fire immediately
        if (isAutoPilot && emailCfg?.apiKey && emailIntegration) {
          sendCompanyEmail({
            to: lead.email,
            subject: emailContent.subject,
            body: emailContent.body,
            fromName: emailCfg.fromName || business.name,
            fromEmail: emailCfg.fromEmail,
            apiKey: emailCfg.apiKey,
            provider: emailIntegration.provider === "sendgrid" ? "sendgrid" : "resend",
          }).then(async (res) => {
            if (res.ok) {
              await Promise.all([
                db.update(outreachLogs)
                  .set({ remoteMessageId: res.messageId, status: "sent", sentAt: new Date() })
                  .where(eq(outreachLogs.id, outreachLog.id)),
                db.update(leads)
                  .set({ status: "contacted" })
                  .where(eq(leads.id, lead.id)),
              ]);
            } else {
              await db.update(outreachLogs)
                .set({ status: "failed", errorMessage: res.error })
                .where(eq(outreachLogs.id, outreachLog.id));
            }
          }).catch((err) => console.warn("[pipeline:email] dispatch failed:", err));
        }
      }
    }
  } catch (err) {
    console.warn("[pipeline:dispatcher] failed to execute pipeline:", (err as Error).message);
  }
}
