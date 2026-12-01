import "server-only";

import { and, eq, isNull, or } from "drizzle-orm";
import { db, leadAlerts, type WebhookType } from "@/db";
import { detectWebhookType, isSafeWebhookUrl } from "./shared";

export { detectWebhookType, isSafeWebhookUrl };

export type AlertLeadPayload = {
  id: string;
  platform: string;
  personName?: string | null;
  username?: string | null;
  profileUrl?: string | null;
  role?: string | null;
  company?: string | null;
  companyDomain?: string | null;
  location?: string | null;
  email?: string | null;
  postUrl: string;
  postExcerpt?: string | null;
  intentScore: number;
  fitScore: number;
  score: number;
  reason?: string | null;
  drafts?: {
    replyComment?: string;
    directMessage?: string;
    coldEmail?: { subject: string; body: string } | null;
  } | null;
  source?: string | null;
  postedAt?: Date | string | null;
};

export function buildSlackPayload(lead: AlertLeadPayload, business: { name: string; website?: string | null }) {
  const who = lead.personName
    ? `${lead.personName}${lead.username ? ` (@${lead.username.replace(/^@/, "")})` : ""}`
    : lead.username
      ? `@${lead.username.replace(/^@/, "")}`
      : "Prospective Buyer";

  const companyRole = [lead.role, lead.company].filter(Boolean).join(" at ") || "Not specified";

  const blocks: unknown[] = [
    {
      type: "header",
      text: {
        type: "plain_text",
        text: `⚡ High Intent Lead Found (${lead.score}/100)`,
        emoji: true,
      },
    },
    {
      type: "section",
      fields: [
        { type: "mrkdwn", text: `*🎯 Fit & Intent:* ${lead.score}/100 (Intent: ${lead.intentScore}, Fit: ${lead.fitScore})` },
        { type: "mrkdwn", text: `*🌐 Source:* ${lead.platform.toUpperCase()}` },
        { type: "mrkdwn", text: `*👤 Author:* ${who}` },
        { type: "mrkdwn", text: `*🏢 Role/Company:* ${companyRole}` },
      ],
    },
  ];

  if (lead.email) {
    blocks.push({
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*📧 Verified Public Email:* \`${lead.email}\``,
      },
    });
  }

  if (lead.postExcerpt) {
    blocks.push({
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*Post Excerpt:*\n>${lead.postExcerpt.replace(/\n+/g, " >")}`,
      },
    });
  }

  if (lead.reason) {
    blocks.push({
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*💡 Qualification Reason:*\n${lead.reason}`,
      },
    });
  }

  if (lead.drafts?.replyComment) {
    blocks.push({
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*💬 Help-First Outreach Draft:*\n>${lead.drafts.replyComment.replace(/\n+/g, " >")}`,
      },
    });
  }

  blocks.push({
    type: "actions",
    elements: [
      {
        type: "button",
        text: { type: "plain_text", text: "👉 Open Thread & Reply", emoji: true },
        url: lead.postUrl,
        style: "primary",
      },
    ],
  });

  blocks.push({
    type: "context",
    elements: [
      {
        type: "mrkdwn",
        text: `Discovered by *RadarOps Intent Radar* for *${business.name}*`,
      },
    ],
  });

  return { blocks, text: `⚡ New qualified lead (${lead.score}/100) from ${lead.platform}: ${lead.postUrl}` };
}

export function buildDiscordPayload(lead: AlertLeadPayload, business: { name: string; website?: string | null }) {
  const color = lead.score >= 85 ? 0x22c55e : lead.score >= 70 ? 0xeab308 : 0x3b82f6;
  const who = lead.personName
    ? `${lead.personName}${lead.username ? ` (@${lead.username.replace(/^@/, "")})` : ""}`
    : lead.username
      ? `@${lead.username.replace(/^@/, "")}`
      : "Prospective Buyer";

  const fields = [
    { name: "Platform", value: lead.platform.toUpperCase(), inline: true },
    { name: "Score", value: `**${lead.score}/100** (Intent: ${lead.intentScore}, Fit: ${lead.fitScore})`, inline: true },
    { name: "Author", value: who, inline: true },
    { name: "Role / Company", value: [lead.role, lead.company].filter(Boolean).join(" at ") || "Not specified", inline: true },
  ];

  if (lead.email) {
    fields.push({ name: "Verified Email", value: `\`${lead.email}\``, inline: true });
  }

  if (lead.reason) {
    fields.push({ name: "Why Qualified", value: lead.reason, inline: false });
  }

  if (lead.postExcerpt) {
    fields.push({ name: "Post Excerpt", value: lead.postExcerpt.slice(0, 500), inline: false });
  }

  if (lead.drafts?.replyComment) {
    fields.push({ name: "Drafted Reply", value: lead.drafts.replyComment.slice(0, 500), inline: false });
  }

  return {
    content: `⚡ **New Qualified Lead Alert** for **${business.name}**!`,
    embeds: [
      {
        title: `⚡ Lead Found on ${lead.platform.toUpperCase()} (${lead.score}/100)`,
        url: lead.postUrl,
        color,
        fields,
        footer: { text: `RadarOps Intent Radar • ${business.name}` },
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

export function buildGenericPayload(lead: AlertLeadPayload, business: { id: string; name: string; website?: string | null }) {
  return {
    event: "lead.qualified",
    timestamp: new Date().toISOString(),
    business: {
      id: business.id,
      name: business.name,
      website: business.website,
    },
    lead: {
      id: lead.id,
      platform: lead.platform,
      personName: lead.personName,
      username: lead.username,
      profileUrl: lead.profileUrl,
      role: lead.role,
      company: lead.company,
      companyDomain: lead.companyDomain,
      location: lead.location,
      email: lead.email,
      postUrl: lead.postUrl,
      postExcerpt: lead.postExcerpt,
      intentScore: lead.intentScore,
      fitScore: lead.fitScore,
      score: lead.score,
      reason: lead.reason,
      drafts: lead.drafts,
      source: lead.source,
      postedAt: lead.postedAt,
    },
  };
}

export async function dispatchLeadAlert(
  lead: AlertLeadPayload,
  business: { id: string; name: string; website?: string | null; userId?: number | null }
): Promise<void> {
  try {
    const alerts = await db
      .select()
      .from(leadAlerts)
      .where(
        and(
          eq(leadAlerts.enabled, true),
          or(eq(leadAlerts.businessId, business.id), isNull(leadAlerts.businessId))
        )
      );

    if (!alerts.length) return;

    const matchedAlerts = alerts.filter(
      (alert) => lead.score >= alert.minScore || (alert.notifyOnEmailFound && Boolean(lead.email))
    );

    if (!matchedAlerts.length) return;

    await Promise.allSettled(
      matchedAlerts.map(async (alert) => {
        if (!isSafeWebhookUrl(alert.webhookUrl)) return;

        let payload: unknown;
        const type = alert.webhookType || detectWebhookType(alert.webhookUrl);
        if (type === "slack") {
          payload = buildSlackPayload(lead, business);
        } else if (type === "discord") {
          payload = buildDiscordPayload(lead, business);
        } else {
          payload = buildGenericPayload(lead, business);
        }

        await fetch(alert.webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(5_000),
        });
      })
    );
  } catch (err) {
    console.warn("[webhook] dispatch failed silently:", (err as Error).message);
  }
}

export async function sendTestAlert(
  webhookUrl: string,
  webhookType?: WebhookType
): Promise<{ success: boolean; status?: number; error?: string }> {
  if (!isSafeWebhookUrl(webhookUrl)) {
    return { success: false, error: "Invalid or restricted webhook URL." };
  }

  const type = webhookType || detectWebhookType(webhookUrl);
  const sampleBusiness = { id: "test-biz", name: "Acme Analytics", website: "https://acmeanalytics.io" };
  const sampleLead: AlertLeadPayload = {
    id: "test-lead-id",
    platform: "reddit",
    personName: "Jordan Vance",
    username: "jvance_growth",
    profileUrl: "https://reddit.com/user/jvance_growth",
    role: "Head of Growth",
    company: "SaaS Scale Inc",
    companyDomain: "saasscale.com",
    location: "San Francisco, CA",
    email: "jordan@saasscale.com",
    postUrl: "https://www.reddit.com/r/SaaS/comments/lead_alert_test",
    postExcerpt: "Looking for an autonomous intent radar tool to catch prospects talking about analytics tools on Reddit and Twitter.",
    intentScore: 94,
    fitScore: 90,
    score: 92,
    reason: "Prospect is directly asking for automated social intent monitoring software for growth teams.",
    drafts: {
      replyComment: "We built RadarOps to solve this exact problem — monitors social channels 24/7 and alerts your team via Slack & Discord.",
      directMessage: "Hey Jordan, saw your post in r/SaaS about social intent discovery. Sent you some benchmarks on how other SaaS growth teams run it.",
      coldEmail: {
        subject: "Autonomous intent radar for SaaS Scale Inc",
        body: "Hi Jordan,\n\nSaw your thread in r/SaaS regarding automated intent tracking...",
      },
    },
    source: "web",
    postedAt: new Date(),
  };

  let body: unknown;
  if (type === "slack") {
    body = buildSlackPayload(sampleLead, sampleBusiness);
  } else if (type === "discord") {
    body = buildDiscordPayload(sampleLead, sampleBusiness);
  } else {
    body = buildGenericPayload(sampleLead, sampleBusiness);
  }

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(6_000),
    });

    if (!res.ok) {
      const errorText = await res.text().catch(() => "");
      return { success: false, status: res.status, error: `Webhook returned HTTP ${res.status}: ${errorText.slice(0, 100)}` };
    }
    return { success: true, status: res.status };
  } catch (err) {
    return { success: false, error: (err as Error).message || "Connection timeout or network failure" };
  }
}
