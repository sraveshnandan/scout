"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, leads, businesses } from "@/db";
import { getDbUser } from "@/lib/businesses";
import {
  pushToSmartlead,
  pushToInstantly,
  pushToGenericWebhook,
  type OutboundLeadPayload,
} from "@/lib/integrations/outbound";

const pushSchema = z.object({
  leadId: z.string().uuid(),
  target: z.enum(["smartlead", "instantly", "webhook"]),
  campaignId: z.string().trim().optional(), // for smartlead / instantly
  webhookUrl: z.string().url().optional(), // for generic webhook
});

export type PushAction =
  | { ok: true; message?: string; remoteId?: string }
  | { ok: false; error: string };

/**
 * Server Action: push a single lead to Smartlead, Instantly, or a generic webhook.
 * API keys are read from env vars — never sent client-side.
 */
export async function pushLeadAction(input: z.infer<typeof pushSchema>): Promise<PushAction> {
  const user = await getDbUser();
  if (!user) return { ok: false, error: "Not authenticated." };

  const parsed = pushSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };

  const { leadId, target, campaignId, webhookUrl } = parsed.data;

  // Load lead + verify ownership via business
  const lead = await db.query.leads.findFirst({ where: eq(leads.id, leadId) });
  if (!lead) return { ok: false, error: "Lead not found." };

  const business = await db.query.businesses.findFirst({
    where: and(eq(businesses.id, lead.businessId), eq(businesses.userId, user.id)),
  });
  if (!business) return { ok: false, error: "Lead not found." };

  const payload: OutboundLeadPayload = {
    id: lead.id,
    personName: lead.personName,
    username: lead.username,
    email: lead.email,
    role: lead.role,
    company: lead.company,
    companyDomain: lead.companyDomain,
    location: lead.location,
    platform: lead.platform,
    postUrl: lead.postUrl,
    postExcerpt: lead.postExcerpt,
    intentScore: lead.intentScore,
    fitScore: lead.fitScore,
    score: lead.score,
    replyDraft: lead.drafts?.replyComment ?? null,
    dmDraft: lead.drafts?.directMessage ?? null,
    coldEmailSubject: lead.drafts?.coldEmail?.subject ?? null,
    coldEmailBody: lead.drafts?.coldEmail?.body ?? null,
  };

  if (target === "smartlead") {
    const apiKey = process.env.SMARTLEAD_API_KEY;
    if (!apiKey) return { ok: false, error: "SMARTLEAD_API_KEY is not configured." };
    if (!campaignId) return { ok: false, error: "Campaign ID is required for Smartlead." };
    return pushToSmartlead(payload, campaignId, apiKey);
  }

  if (target === "instantly") {
    const apiKey = process.env.INSTANTLY_API_KEY;
    if (!apiKey) return { ok: false, error: "INSTANTLY_API_KEY is not configured." };
    if (!campaignId) return { ok: false, error: "Campaign ID is required for Instantly." };
    return pushToInstantly(payload, campaignId, apiKey);
  }

  if (target === "webhook") {
    if (!webhookUrl) return { ok: false, error: "Webhook URL is required." };
    return pushToGenericWebhook(payload, webhookUrl);
  }

  return { ok: false, error: "Unknown push target." };
}
