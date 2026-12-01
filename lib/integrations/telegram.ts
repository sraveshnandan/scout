import "server-only";

/**
 * Telegram Bot Outbound Connector
 *
 * Sends real-time speed-to-lead notifications to Telegram channels or private chats.
 * Docs: https://core.telegram.org/bots/api#sendmessage
 */

export function escapeTelegramHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export type TelegramLeadPayload = {
  personName?: string | null;
  username?: string | null;
  platform: string;
  score: number;
  intentScore: number;
  fitScore: number;
  reason?: string | null;
  postUrl: string;
  postExcerpt?: string | null;
  email?: string | null;
  replyDraft?: string | null;
  businessName: string;
};

export async function testTelegramConnection(
  botToken: string,
  chatId: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const text = `🚀 <b>Velosig Bot Connected!</b>\n\nYour Telegram integration is active. You will receive real-time alerts when high-intent leads are discovered.`;
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ description: res.statusText }));
      return { ok: false, error: err.description || `HTTP ${res.status}` };
    }

    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export async function sendTelegramLeadAlert(
  botToken: string,
  chatId: string,
  lead: TelegramLeadPayload
): Promise<boolean> {
  const who = lead.personName
    ? `${lead.personName}${lead.username ? ` (@${lead.username.replace(/^@/, "")})` : ""}`
    : lead.username
      ? `@${lead.username.replace(/^@/, "")}`
      : "Prospective Buyer";

  const lines = [
    `🎯 <b>New High-Intent Lead Detected!</b>`,
    `<b>Business:</b> ${escapeTelegramHtml(lead.businessName)}`,
    `<b>Lead:</b> ${escapeTelegramHtml(who)}`,
    `<b>Platform:</b> ${escapeTelegramHtml(lead.platform.toUpperCase())}`,
    `<b>Score:</b> 🔥 ${lead.score}/100 (Intent: ${lead.intentScore} | Fit: ${lead.fitScore})`,
  ];

  if (lead.email) {
    lines.push(`<b>Verified Email:</b> <code>${escapeTelegramHtml(lead.email)}</code>`);
  }

  if (lead.reason) {
    lines.push(`\n<b>Why Qualified:</b> <i>${escapeTelegramHtml(lead.reason)}</i>`);
  }

  if (lead.postExcerpt) {
    lines.push(`\n<b>Post Excerpt:</b>\n<blockquote>${escapeTelegramHtml(lead.postExcerpt.slice(0, 200))}…</blockquote>`);
  }

  if (lead.replyDraft) {
    lines.push(`\n<b>Suggested 90/10 Reply:</b>\n<code>${escapeTelegramHtml(lead.replyDraft.slice(0, 240))}…</code>`);
  }

  const text = lines.join("\n");

  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        reply_markup: {
          inline_keyboard: [
            [{ text: "🔗 Open Original Post", url: lead.postUrl }],
          ],
        },
      }),
    });

    return res.ok;
  } catch (err) {
    console.warn("[telegram-alert] failed to send:", (err as Error).message);
    return false;
  }
}
