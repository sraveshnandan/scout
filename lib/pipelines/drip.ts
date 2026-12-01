import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import { db, leads, businesses, pipelines, outreachLogs, integrations } from "@/db";
import { sendCompanyEmail } from "@/lib/integrations/email";
import { extractTemplateVariables, renderTemplateString } from "./template";

export type DripExecutionResult = {
  processed: number;
  sent: number;
  skipped: number;
  failed: number;
  errors: string[];
};

/**
 * Execute automated multi-step follow-ups for prospects who haven't replied.
 * Strict Anti-Spam Guarantee: If a lead has replied, they are PERMANENTLY skipped.
 */
export async function executePipelineDrip(businessId: string): Promise<DripExecutionResult> {
  const result: DripExecutionResult = {
    processed: 0,
    sent: 0,
    skipped: 0,
    failed: 0,
    errors: [],
  };

  try {
    const biz = await db.query.businesses.findFirst({
      where: eq(businesses.id, businessId),
    });
    if (!biz || !biz.userId) {
      result.errors.push("Business or user not found");
      return result;
    }

    // Find active pipelines with follow-up enabled
    const activePipelines = await db
      .select()
      .from(pipelines)
      .where(and(eq(pipelines.businessId, businessId), eq(pipelines.enabled, true), eq(pipelines.followUpEnabled, true)));

    if (!activePipelines.length) return result;

    const pipelineMap = new Map(activePipelines.map((p) => [p.id, p]));

    // Find email integration for this user
    const userIntegrations = await db
      .select()
      .from(integrations)
      .where(and(eq(integrations.userId, biz.userId), eq(integrations.enabled, true)));

    const emailIntegration = userIntegrations.find((i) => i.provider === "resend" || i.provider === "sendgrid");
    const emailCfg = emailIntegration?.config as { apiKey?: string; fromName?: string; fromEmail?: string } | undefined;

    if (!emailCfg?.apiKey || !emailIntegration) {
      result.errors.push("No active email integration configured for drip sequences.");
      return result;
    }

    // Find initial sent outreach logs that qualify for a follow-up
    const candidateLogs = await db
      .select({
        log: outreachLogs,
        lead: leads,
      })
      .from(outreachLogs)
      .innerJoin(leads, eq(outreachLogs.leadId, leads.id))
      .where(
        and(
          eq(leads.businessId, businessId),
          eq(outreachLogs.channel, "email"),
          eq(outreachLogs.status, "sent"),
          eq(outreachLogs.step, 1),
          isNull(outreachLogs.repliedAt)
        )
      );

    const now = new Date();

    for (const { log, lead } of candidateLogs) {
      if (!log.pipelineId) continue;
      const pipeline = pipelineMap.get(log.pipelineId);
      if (!pipeline) continue;

      result.processed++;

      // Strict Anti-Spam Check 1: Has lead already replied on the leads record?
      if (lead.status === "replied") {
        result.skipped++;
        continue;
      }

      // Strict Anti-Spam Check 2: Has a step 2 follow-up already been dispatched?
      const existingStep2 = await db.query.outreachLogs.findFirst({
        where: and(eq(outreachLogs.leadId, lead.id), eq(outreachLogs.step, 2)),
      });
      if (existingStep2) {
        result.skipped++;
        continue;
      }

      // Check delay days threshold
      const sentTime = log.sentAt ? new Date(log.sentAt).getTime() : new Date(log.createdAt).getTime();
      const delayMs = pipeline.followUpDelayDays * 24 * 60 * 60 * 1000;
      if (now.getTime() - sentTime < delayMs) {
        result.skipped++;
        continue;
      }

      if (!lead.email) {
        result.skipped++;
        continue;
      }

      // Resolve follow-up email content
      const vars = extractTemplateVariables(lead, biz);
      let subject = pipeline.followUpSubjectTemplate?.trim();
      let body = pipeline.followUpBodyTemplate?.trim();

      if (subject) {
        subject = renderTemplateString(subject, vars);
      } else {
        subject = `Re: ${log.subject || `Quick question re: ${vars.reason}`}`;
      }

      if (body) {
        body = renderTemplateString(body, vars);
      } else {
        body = `Hi ${vars.first_name},\n\nChecking in on this to see if comparing notes around ${vars.reason} would be helpful for your team right now.\n\nNo worries either way!\n\nBest,\n${vars.my_company}`;
      }

      // Dispatch Follow-Up Email
      try {
        const sendRes = await sendCompanyEmail({
          to: lead.email,
          subject,
          body,
          provider: emailIntegration.provider as "resend" | "sendgrid",
          apiKey: emailCfg.apiKey,
          fromName: emailCfg.fromName || biz.name,
          fromEmail: emailCfg.fromEmail,
        });

        if (sendRes.ok) {
          await db.insert(outreachLogs).values({
            leadId: lead.id,
            pipelineId: pipeline.id,
            channel: "email",
            status: "sent",
            step: 2,
            subject,
            body,
            recipient: lead.email,
            remoteMessageId: sendRes.messageId,
            sentAt: new Date(),
          });
          result.sent++;
        } else {
          result.failed++;
          result.errors.push(`Lead ${lead.id}: ${sendRes.error}`);
        }
      } catch (err) {
        result.failed++;
        result.errors.push((err as Error).message);
      }
    }

    return result;
  } catch (err) {
    result.errors.push((err as Error).message);
    return result;
  }
}
