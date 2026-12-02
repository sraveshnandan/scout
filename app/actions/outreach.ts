"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq } from "drizzle-orm";
import { db, leads, businesses, integrations, pipelines, outreachLogs, type OutreachLog } from "@/db";
import { getDbUser } from "@/lib/businesses";
import { invalidateLeadCache } from "@/lib/leads";
import { sendCompanyEmail } from "@/lib/integrations/email";
import { resolveOutreachEmail } from "@/lib/pipelines/template";
import { dispatchLeadAlert } from "@/lib/alerts/webhook";

export async function getLeadOutreachAction(leadId: string): Promise<{ logs: OutreachLog[]; error?: string }> {
  const user = await getDbUser();
  if (!user) return { logs: [], error: "Unauthorized" };

  try {
    const lead = await db.query.leads.findFirst({
      where: eq(leads.id, leadId),
    });
    if (!lead) return { logs: [], error: "Lead not found" };

    const biz = await db.query.businesses.findFirst({
      where: and(eq(businesses.id, lead.businessId), eq(businesses.userId, user.id)),
    });
    if (!biz) return { logs: [], error: "Lead not found" };

    const logs = await db
      .select()
      .from(outreachLogs)
      .where(eq(outreachLogs.leadId, leadId))
      .orderBy(outreachLogs.createdAt);

    return { logs };
  } catch (err) {
    return { logs: [], error: (err as Error).message };
  }
}

export async function sendLeadOutreachAction(
  leadId: string,
  pipelineId?: string
): Promise<{ success: boolean; error?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };

  try {
    const lead = await db.query.leads.findFirst({
      where: eq(leads.id, leadId),
    });
    if (!lead) return { success: false, error: "Lead not found" };

    const biz = await db.query.businesses.findFirst({
      where: and(eq(businesses.id, lead.businessId), eq(businesses.userId, user.id)),
    });
    if (!biz) return { success: false, error: "Lead not found" };

    if (!lead.email) {
      return { success: false, error: "This lead does not have a verified email address." };
    }

    // Check if there is an active pipeline (either specified or highest scoring for this biz)
    let activePipeline = pipelineId
      ? await db.query.pipelines.findFirst({
          where: and(eq(pipelines.id, pipelineId), eq(pipelines.businessId, biz.id)),
        })
      : null;

    if (!activePipeline) {
      activePipeline = await db.query.pipelines.findFirst({
        where: and(eq(pipelines.businessId, biz.id), eq(pipelines.enabled, true)),
        orderBy: desc(pipelines.createdAt),
      });
    }

    const emailContent = resolveOutreachEmail(activePipeline, lead, biz);

    // Find active email integration (Resend or SendGrid)
    const activeIntegrations = await db
      .select()
      .from(integrations)
      .where(and(eq(integrations.userId, user.id), eq(integrations.enabled, true)));

    const emailIntegration = activeIntegrations.find((i) => i.provider === "resend" || i.provider === "sendgrid");

    if (!emailIntegration) {
      return {
        success: false,
        error: "No email integration configured. Please connect Resend or SendGrid in the Marketplace.",
      };
    }

    const emailCfg = emailIntegration.config as { apiKey?: string; fromName?: string; fromEmail?: string; replyTo?: string } | undefined;
    if (!emailCfg?.apiKey) {
      return { success: false, error: "Email provider API key is missing. Check your settings in Marketplace." };
    }

    const result = await sendCompanyEmail({
      to: lead.email,
      subject: emailContent.subject,
      body: emailContent.body,
      provider: emailIntegration.provider as "resend" | "sendgrid",
      apiKey: emailCfg.apiKey,
      fromName: emailCfg.fromName || biz.name,
      fromEmail: emailCfg.fromEmail,
      replyTo: emailCfg.replyTo,
    });

    if (!result.ok) {
      // Log failed outreach
      await db.insert(outreachLogs).values({
        leadId: lead.id,
        pipelineId: activePipeline?.id,
        channel: "email",
        status: "failed",
        subject: emailContent.subject,
        body: emailContent.body,
        recipient: lead.email,
        errorMessage: result.error,
      });
      return { success: false, error: result.error };
    }

    // Log sent outreach
    await db.insert(outreachLogs).values({
      leadId: lead.id,
      pipelineId: activePipeline?.id,
      channel: "email",
      status: "sent",
      subject: emailContent.subject,
      body: emailContent.body,
      recipient: lead.email,
      remoteMessageId: result.messageId,
      sentAt: new Date(),
    });

    // Update lead status to contacted
    await db.update(leads).set({ status: "contacted" }).where(eq(leads.id, lead.id));
    invalidateLeadCache(lead.businessId);

    revalidatePath("/leads");
    return { success: true };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

/**
 * Record an Inbound Lead Reply and Dispatch Real-Time Alerts
 */
export async function recordLeadReplyAction(
  leadId: string,
  replyText?: string
): Promise<{ success: boolean; error?: string }> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };

  try {
    const lead = await db.query.leads.findFirst({
      where: eq(leads.id, leadId),
    });
    if (!lead) return { success: false, error: "Lead not found" };

    const biz = await db.query.businesses.findFirst({
      where: and(eq(businesses.id, lead.businessId), eq(businesses.userId, user.id)),
    });
    if (!biz) return { success: false, error: "Lead not found" };

    // Update lead status to replied
    await db.update(leads).set({ status: "replied" }).where(eq(leads.id, lead.id));
    invalidateLeadCache(lead.businessId);

    // Update latest outreach log
    const latestLog = await db.query.outreachLogs.findFirst({
      where: eq(outreachLogs.leadId, lead.id),
      orderBy: desc(outreachLogs.createdAt),
    });

    if (latestLog) {
      await db
        .update(outreachLogs)
        .set({ status: "replied", repliedAt: new Date() })
        .where(eq(outreachLogs.id, latestLog.id));
    }

    // Trigger Real-Time Speed-to-Lead Alert across user channels
    const userIntegrations = await db
      .select()
      .from(integrations)
      .where(and(eq(integrations.userId, user.id), eq(integrations.enabled, true)));

    const tgIntegration = userIntegrations.find((i) => i.provider === "telegram");
    const tgCfg = tgIntegration?.config as { botToken?: string; chatId?: string } | undefined;

    if (tgCfg?.botToken && tgCfg?.chatId) {
      const displayName = lead.personName || lead.username || "Prospect";
      const leadUrl = `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/leads`;
      const replySnippet = replyText ? `\n\n💬 <i>"${replyText.slice(0, 300)}"</i>` : "";

      const msg = `🔥 <b>LEAD REPLIED!</b>\n\n<b>${displayName}</b> has responded to your cold outreach!${replySnippet}\n\n🏢 <b>Business:</b> ${biz.name}\n📧 <b>Email:</b> <code>${lead.email || "N/A"}</code>\n\n<a href="${leadUrl}">👉 View Lead & Continue Conversation</a>`;

      await fetch(`https://api.telegram.org/bot${tgCfg.botToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: tgCfg.chatId,
          text: msg,
          parse_mode: "HTML",
        }),
      }).catch((err) => console.warn("[reply:telegram] failed:", err));
    }

    // Also dispatch to webhooks (Slack, Discord)
    await dispatchLeadAlert(
      {
        id: lead.id,
        platform: lead.platform,
        personName: `🔥 REPLIED: ${lead.personName || lead.username}`,
        username: lead.username,
        score: 100, // Top priority
        intentScore: 100,
        fitScore: 100,
        reason: replyText ? `Prospect replied: "${replyText.slice(0, 150)}..."` : "Prospect responded to your outreach sequence!",
        postUrl: lead.postUrl,
        postExcerpt: lead.postExcerpt,
        email: lead.email,
      },
      biz
    ).catch((err) => console.warn("[reply:webhook] failed:", err));

    revalidatePath("/leads");
    return { success: true };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

/**
 * Open a social lead's thread in Cloud Computer Co-Pilot for 1-click human assist
 */
export async function openPostInCloudComputerAction(leadId: string): Promise<{
  success: boolean;
  previewUrl?: string;
  postUrl?: string;
  error?: string;
}> {
  const user = await getDbUser();
  if (!user) return { success: false, error: "Unauthorized" };

  try {
    const lead = await db.query.leads.findFirst({
      where: eq(leads.id, leadId),
    });
    if (!lead) return { success: false, error: "Lead not found" };

    const biz = await db.query.businesses.findFirst({
      where: and(eq(businesses.id, lead.businessId), eq(businesses.userId, user.id)),
    });
    if (!biz) return { success: false, error: "Lead not found" };

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(lead.postUrl);
      if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
        return { success: false, error: "Invalid post URL protocol" };
      }
    } catch {
      return { success: false, error: "Invalid post URL" };
    }

    const { startUserComputer } = await import("@/lib/computer/store");
    const { openUrl, getPreviewUrl } = await import("@/lib/computer/client");

    const computer = await startUserComputer(user.id);
    await openUrl(computer.id, parsedUrl.toString());
    const previewUrl = await getPreviewUrl(computer.id, false);

    return {
      success: true,
      previewUrl,
      postUrl: lead.postUrl,
    };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}
