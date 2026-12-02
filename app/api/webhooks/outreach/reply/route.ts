import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { timingSafeEqual } from "node:crypto";
import { and, desc, eq, ilike } from "drizzle-orm";
import { db, leads, businesses, integrations, outreachLogs } from "@/db";
import { dispatchLeadAlert } from "@/lib/alerts/webhook";
import { escapeTelegramHtml } from "@/lib/integrations/telegram";
import { invalidateLeadCache } from "@/lib/leads";

function verifyWebhookSecret(reqHeaders: Headers, reqUrl: string): boolean {
  const expected = process.env.INBOUND_WEBHOOK_SECRET;
  if (!expected) {
    return process.env.NODE_ENV !== "production";
  }
  const authHeader = reqHeaders.get("authorization");
  const bearer = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
  const headerSecret = reqHeaders.get("x-webhook-secret") || bearer;
  const urlToken = new URL(reqUrl).searchParams.get("token");
  const provided = headerSecret || urlToken;
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Public Webhook for Inbound Cold Email Replies
 *
 * Supports incoming webhooks from:
 * 1. Resend Inbound Webhooks (email.replied / incoming email events)
 * 2. SendGrid Inbound Parse Webhooks
 * 3. Custom Mail Forwarders & Gateways
 */
export async function POST(req: Request) {
  const reqHeaders = await headers();
  if (!verifyWebhookSecret(reqHeaders, req.url)) {
    return NextResponse.json({ error: "Unauthorized webhook signature" }, { status: 401 });
  }
  try {
    const body = await req.json().catch(() => ({}));

    // Extract sender email and reply text from various webhook payload structures
    const fromRaw =
      body.from ||
      body.sender ||
      body.email ||
      body.data?.from ||
      (Array.isArray(body.from) ? body.from[0]?.address : null);

    const replyBody =
      body.text ||
      body.body ||
      body.plainText ||
      body.data?.text ||
      body.subject ||
      "Prospect replied to outreach";

    const remoteMessageId = body.messageId || body.data?.message_id || body.inReplyTo;

    if (!fromRaw && !remoteMessageId) {
      return NextResponse.json({ error: "Missing sender email or message identifier" }, { status: 400 });
    }

    // Extract email address if format is "Name <user@domain.com>"
    let emailAddress = "";
    if (typeof fromRaw === "string") {
      const match = fromRaw.match(/<([^>]+)>/) || [null, fromRaw];
      emailAddress = (match[1] || fromRaw).trim().toLowerCase();
    }

    // Find lead by email or matching remoteMessageId
    let matchedLead = null;

    if (emailAddress) {
      matchedLead = await db.query.leads.findFirst({
        where: ilike(leads.email, emailAddress),
      });
    }

    if (!matchedLead && remoteMessageId) {
      const log = await db.query.outreachLogs.findFirst({
        where: eq(outreachLogs.remoteMessageId, remoteMessageId),
      });
      if (log) {
        matchedLead = await db.query.leads.findFirst({
          where: eq(leads.id, log.leadId),
        });
      }
    }

    if (!matchedLead) {
      return NextResponse.json({ message: "No matching lead found for sender", email: emailAddress }, { status: 200 });
    }

    // Update lead status to replied
    await db.update(leads).set({ status: "replied" }).where(eq(leads.id, matchedLead.id));
    invalidateLeadCache(matchedLead.businessId);

    // Update latest outreach log
    const latestLog = await db.query.outreachLogs.findFirst({
      where: eq(outreachLogs.leadId, matchedLead.id),
      orderBy: desc(outreachLogs.createdAt),
    });

    if (latestLog) {
      await db
        .update(outreachLogs)
        .set({ status: "replied", repliedAt: new Date() })
        .where(eq(outreachLogs.id, latestLog.id));
    }

    // Fetch business and user to send alerts
    const biz = await db.query.businesses.findFirst({
      where: eq(businesses.id, matchedLead.businessId),
    });

    if (biz && biz.userId) {
      const userIntegrations = await db
        .select()
        .from(integrations)
        .where(and(eq(integrations.userId, biz.userId), eq(integrations.enabled, true)));

      const tgIntegration = userIntegrations.find((i) => i.provider === "telegram");
      const tgCfg = tgIntegration?.config as { botToken?: string; chatId?: string } | undefined;

      if (tgCfg?.botToken && tgCfg?.chatId) {
        const displayName = escapeTelegramHtml(matchedLead.personName || matchedLead.username || "Prospect");
        const leadUrl = `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/leads`;
        const snippet = replyBody ? `\n\n💬 <i>"${escapeTelegramHtml(String(replyBody).slice(0, 300))}"</i>` : "";

        const msg = `🔥 <b>INBOUND EMAIL REPLY!</b>\n\n<b>${displayName}</b> has replied to your sequence!${snippet}\n\n🏢 <b>Business:</b> ${escapeTelegramHtml(biz.name)}\n📧 <b>Email:</b> <code>${escapeTelegramHtml(matchedLead.email || emailAddress)}</code>\n\n<a href="${leadUrl}">👉 Open Lead in Velosig</a>`;

        fetch(`https://api.telegram.org/bot${tgCfg.botToken}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: tgCfg.chatId,
            text: msg,
            parse_mode: "HTML",
          }),
        }).catch((err) => console.warn("[webhook:telegram] failed:", err));
      }

      // Dispatch to webhook channels (Slack, Discord)
      dispatchLeadAlert(
        {
          id: matchedLead.id,
          platform: matchedLead.platform,
          personName: `🔥 EMAIL REPLY: ${matchedLead.personName || matchedLead.username}`,
          username: matchedLead.username,
          score: 100,
          intentScore: 100,
          fitScore: 100,
          reason: `Prospect replied via email: "${String(replyBody).slice(0, 150)}..."`,
          postUrl: matchedLead.postUrl,
          postExcerpt: matchedLead.postExcerpt,
          email: matchedLead.email,
        },
        biz
      ).catch((err) => console.warn("[webhook:alerts] failed:", err));
    }

    return NextResponse.json({
      success: true,
      leadId: matchedLead.id,
      status: "replied",
    });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
