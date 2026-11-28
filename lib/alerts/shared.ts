export type WebhookType = "slack" | "discord" | "generic";

export function detectWebhookType(url: string): WebhookType {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    if (host.includes("hooks.slack.com")) return "slack";
    if (host.includes("discord.com") || host.includes("discordapp.com")) {
      if (u.pathname.includes("/api/webhooks")) return "discord";
    }
  } catch {
    // Ignore invalid URLs
  }
  return "generic";
}

export function isSafeWebhookUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (!["https:", "http:"].includes(parsed.protocol)) return false;
    const hostname = parsed.hostname.toLowerCase();
    if (process.env.NODE_ENV === "production") {
      if (parsed.protocol !== "https:") return false;
      if (
        hostname === "localhost" ||
        hostname.endsWith(".local") ||
        hostname.endsWith(".internal") ||
        hostname.endsWith(".localhost") ||
        /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|169\.254\.|0\.)/.test(hostname) ||
        /^(:|fc|fd|fe80)/.test(hostname)
      ) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}
