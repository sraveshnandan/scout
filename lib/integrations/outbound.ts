import "server-only";

/**
 * Phase 3: Outbound CRM & Campaign Connectors
 *
 * Provides 1-click push to Smartlead, Instantly, and a generic webhook.
 * All calls are fire-once per lead; they write to the CRM and return
 * the remote ID or a success boolean.
 *
 * RadarOps never auto-sends — humans choose when to push.
 */

export type OutboundLeadPayload = {
  id: string;
  personName?: string | null;
  username?: string | null;
  email?: string | null;
  role?: string | null;
  company?: string | null;
  companyDomain?: string | null;
  location?: string | null;
  platform: string;
  postUrl: string;
  postExcerpt?: string | null;
  intentScore: number;
  fitScore: number;
  score: number;
  replyDraft?: string | null;
  dmDraft?: string | null;
  coldEmailSubject?: string | null;
  coldEmailBody?: string | null;
};

export type PushResult =
  | { ok: true; remoteId?: string; message?: string }
  | { ok: false; error: string };

/* ---------- Smartlead ---------- */

/**
 * Pushes a lead to a Smartlead campaign as a new prospect.
 * Requires: SMARTLEAD_API_KEY env var + campaignId.
 * Docs: https://api.smartlead.ai/reference
 */
export async function pushToSmartlead(
  lead: OutboundLeadPayload,
  campaignId: string,
  apiKey: string
): Promise<PushResult> {
  if (!lead.email) {
    return { ok: false, error: "Smartlead requires a verified email address for this lead." };
  }

  const firstName = lead.personName?.split(" ")[0] ?? lead.username ?? "there";
  const lastName = lead.personName?.split(" ").slice(1).join(" ") || "";

  const body = {
    lead_list: [
      {
        email: lead.email,
        first_name: firstName,
        last_name: lastName,
        company_name: lead.company ?? "",
        website: lead.companyDomain ? `https://${lead.companyDomain}` : "",
        location: lead.location ?? "",
        custom_fields: {
          scout_lead_id: lead.id,
          platform: lead.platform,
          post_url: lead.postUrl,
          intent_score: String(lead.intentScore),
          fit_score: String(lead.fitScore),
          cold_email_subject: lead.coldEmailSubject ?? "",
          cold_email_body: lead.coldEmailBody ?? "",
        },
      },
    ],
  };

  try {
    const res = await fetch(
      `https://server.smartlead.ai/api/v1/campaigns/${encodeURIComponent(campaignId)}/leads`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "api-key": apiKey,
        },
        body: JSON.stringify(body),
      }
    );

    if (!res.ok) {
      const text = await res.text().catch(() => res.statusText);
      return { ok: false, error: `Smartlead API error ${res.status}: ${text}` };
    }

    const data = (await res.json()) as { lead_id?: string | number };
    return { ok: true, remoteId: String(data.lead_id ?? ""), message: "Lead added to Smartlead campaign." };
  } catch (err) {
    return { ok: false, error: `Smartlead request failed: ${(err as Error).message}` };
  }
}

/* ---------- Instantly ---------- */

/**
 * Pushes a lead to an Instantly campaign.
 * Requires: INSTANTLY_API_KEY env var + campaignId.
 * Docs: https://app.instantly.ai/app/settings/integrations (API tab)
 */
export async function pushToInstantly(
  lead: OutboundLeadPayload,
  campaignId: string,
  apiKey: string
): Promise<PushResult> {
  if (!lead.email) {
    return { ok: false, error: "Instantly requires a verified email address for this lead." };
  }

  const body = {
    api_key: apiKey,
    campaign_id: campaignId,
    email: lead.email,
    first_name: lead.personName?.split(" ")[0] ?? lead.username ?? "",
    last_name: lead.personName?.split(" ").slice(1).join(" ") ?? "",
    company_name: lead.company ?? "",
    website: lead.companyDomain ? `https://${lead.companyDomain}` : "",
    personalization: lead.coldEmailBody ?? lead.replyDraft ?? "",
    custom_variables: {
      scout_lead_id: lead.id,
      platform: lead.platform,
      post_url: lead.postUrl,
      intent_score: String(lead.intentScore),
    },
  };

  try {
    const res = await fetch("https://api.instantly.ai/api/v1/lead/add", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => res.statusText);
      return { ok: false, error: `Instantly API error ${res.status}: ${text}` };
    }

    const data = (await res.json()) as { status?: string };
    return { ok: true, message: data.status ?? "Lead added to Instantly campaign." };
  } catch (err) {
    return { ok: false, error: `Instantly request failed: ${(err as Error).message}` };
  }
}

/* ---------- Generic Webhook (Zapier / Make / HubSpot) ---------- */

/**
 * POSTs lead data to any user-configured webhook URL.
 * Compatible with Zapier Webhooks, Make (Integromat), and HubSpot Workflow webhooks.
 */
export async function pushToGenericWebhook(
  lead: OutboundLeadPayload,
  webhookUrl: string
): Promise<PushResult> {
  // Basic SSRF guard — same as Phase 1 alert guard
  try {
    const url = new URL(webhookUrl);
    if (!["https:", "http:"].includes(url.protocol)) {
      return { ok: false, error: "Webhook URL must use http or https." };
    }
    const privateRanges = [/^localhost$/i, /^127\./, /^10\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[01])\./];
    if (privateRanges.some((r) => r.test(url.hostname))) {
      return { ok: false, error: "Webhook URL cannot point to a private/local network address." };
    }
  } catch {
    return { ok: false, error: "Invalid webhook URL." };
  }

  const payload = {
    scout_lead_id: lead.id,
    name: lead.personName ?? lead.username ?? null,
    email: lead.email ?? null,
    platform: lead.platform,
    role: lead.role ?? null,
    company: lead.company ?? null,
    company_domain: lead.companyDomain ?? null,
    location: lead.location ?? null,
    post_url: lead.postUrl,
    post_excerpt: lead.postExcerpt ?? null,
    intent_score: lead.intentScore,
    fit_score: lead.fitScore,
    score: lead.score,
    reply_draft: lead.replyDraft ?? null,
    dm_draft: lead.dmDraft ?? null,
    cold_email_subject: lead.coldEmailSubject ?? null,
    cold_email_body: lead.coldEmailBody ?? null,
  };

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "RadarOps Agent/1.0" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => res.statusText);
      return { ok: false, error: `Webhook responded with ${res.status}: ${text}` };
    }

    return { ok: true, message: "Lead successfully pushed to webhook." };
  } catch (err) {
    return { ok: false, error: `Webhook request failed: ${(err as Error).message}` };
  }
}
