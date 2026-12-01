import "server-only";

/**
 * Company Email Outreach Connector
 *
 * Sends personalized cold emails to verified lead email addresses.
 * Supports:
 *   1. Resend API (Direct HTTP - recommended for high deliverability)
 *   2. SendGrid API (Direct HTTP)
 *   3. Custom SMTP Relay / HTTP Email Gateway
 */

export type SendEmailOptions = {
  to: string;
  subject: string;
  body: string;
  fromName?: string;
  fromEmail?: string;
  replyTo?: string;
  provider?: "resend" | "sendgrid" | "gateway";
  apiKey?: string;
  gatewayUrl?: string;
};

export type SendEmailResult =
  | { ok: true; messageId: string }
  | { ok: false; error: string };

export async function sendCompanyEmail(opts: SendEmailOptions): Promise<SendEmailResult> {
  const { to, subject, body, fromName, fromEmail, replyTo, provider = "resend" } = opts;

  if (!to || !to.includes("@")) {
    return { ok: false, error: "Invalid recipient email address." };
  }

  // 1. Resend API
  if (provider === "resend") {
    const key = opts.apiKey || process.env.RESEND_API_KEY;
    if (!key) return { ok: false, error: "Resend API key is not configured." };

    const sender = fromEmail ? (fromName ? `${fromName} <${fromEmail}>` : fromEmail) : "Velosig Outreach <onboarding@resend.dev>";

    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          from: sender,
          to: [to],
          subject,
          text: body,
          ...(replyTo ? { reply_to: replyTo } : {}),
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: res.statusText }));
        return { ok: false, error: err.message || `Resend error ${res.status}` };
      }

      const data = (await res.json()) as { id: string };
      return { ok: true, messageId: data.id };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  }

  // 2. SendGrid API
  if (provider === "sendgrid") {
    const key = opts.apiKey || process.env.SENDGRID_API_KEY;
    if (!key) return { ok: false, error: "SendGrid API key is not configured." };

    try {
      const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: to }] }],
          from: { email: fromEmail || "outreach@velosig.vercel.app", name: fromName || "Outreach" },
          subject,
          content: [{ type: "text/plain", value: body }],
        }),
      });

      if (!res.ok) {
        const text = await res.text().catch(() => res.statusText);
        return { ok: false, error: `SendGrid error ${res.status}: ${text}` };
      }

      return { ok: true, messageId: res.headers.get("x-message-id") || `sg-${Date.now()}` };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  }

  // 3. Generic HTTP Gateway
  if (provider === "gateway" && opts.gatewayUrl) {
    try {
      const res = await fetch(opts.gatewayUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to, subject, body, fromName, fromEmail, replyTo }),
      });

      if (!res.ok) {
        return { ok: false, error: `Gateway error: ${res.statusText}` };
      }

      return { ok: true, messageId: `gw-${Date.now()}` };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  }

  return { ok: false, error: `Unsupported email provider: ${provider}` };
}
