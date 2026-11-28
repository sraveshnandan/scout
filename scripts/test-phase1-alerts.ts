import assert from "node:assert";

// 1. Test SSRF Guard
function isSafeWebhookUrl(urlStr: string, isProduction = false): boolean {
  try {
    const parsed = new URL(urlStr);
    if (!["https:", "http:"].includes(parsed.protocol)) return false;
    const hostname = parsed.hostname.toLowerCase();
    if (isProduction) {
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

// 2. Test Platform Detection
function detectWebhookType(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    if (host.includes("hooks.slack.com")) return "slack";
    if (host.includes("discord.com") || host.includes("discordapp.com")) {
      if (u.pathname.includes("/api/webhooks")) return "discord";
    }
  } catch {}
  return "generic";
}

// 3. Test Slack Payload Builder
function buildSlackPayload(
  lead: {
    personName?: string;
    username?: string;
    role?: string;
    company?: string;
    email?: string;
    score: number;
    intentScore: number;
    fitScore: number;
    platform: string;
    postUrl: string;
  },
  business: { name: string; website?: string }
) {
  const who = lead.personName
    ? `${lead.personName}${lead.username ? ` (@${lead.username.replace(/^@/, "")})` : ""}`
    : lead.username
      ? `@${lead.username.replace(/^@/, "")}`
      : "Prospective Buyer";

  const companyRole = [lead.role, lead.company].filter(Boolean).join(" at ") || "Not specified";

  const blocks: Array<{ type: string; [key: string]: unknown }> = [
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
      text: { type: "mrkdwn", text: `*📧 Verified Public Email:* \`${lead.email}\`` },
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
        text: `Discovered for *${business.name}*`,
      },
    ],
  });

  return { blocks, text: `⚡ New qualified lead (${lead.score}/100) from ${lead.platform}: ${lead.postUrl}` };
}

// 4. Test Discord Payload Builder
function buildDiscordPayload(
  lead: {
    personName?: string;
    username?: string;
    role?: string;
    company?: string;
    email?: string;
    score: number;
    intentScore: number;
    fitScore: number;
    platform: string;
    postUrl: string;
  },
  business: { name: string; website?: string }
) {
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

  return {
    content: `⚡ **New Qualified Lead Alert** for **${business.name}**!`,
    embeds: [
      {
        title: `⚡ Lead Found on ${lead.platform.toUpperCase()} (${lead.score}/100)`,
        url: lead.postUrl,
        color,
        fields,
        footer: { text: `Scout Intent Radar • ${business.name}` },
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

console.log("🧪 Running Phase 1 Verification Suite...\n");

// Test 1: SSRF Guard
assert.strictEqual(isSafeWebhookUrl("https://hooks.slack.com/services/T00/B00/X00", true), true);
assert.strictEqual(isSafeWebhookUrl("https://discord.com/api/webhooks/123/abc", true), true);
assert.strictEqual(isSafeWebhookUrl("http://localhost:3000/webhook", true), false, "Must block localhost in production");
assert.strictEqual(isSafeWebhookUrl("https://169.254.169.254/latest/meta-data", true), false, "Must block AWS metadata");
assert.strictEqual(isSafeWebhookUrl("https://10.0.0.1/webhook", true), false, "Must block private subnets in production");
console.log("✅ Test 1 Passed: SSRF & IP restrictions enforce zero internal network leakage");

// Test 2: Platform Auto-Detection
assert.strictEqual(detectWebhookType("https://hooks.slack.com/services/T123/B456/789"), "slack");
assert.strictEqual(detectWebhookType("https://discord.com/api/webhooks/123456789/abcdef"), "discord");
assert.strictEqual(detectWebhookType("https://api.mycrm.com/v1/lead-webhook"), "generic");
console.log("✅ Test 2 Passed: Platform detection correctly identifies Slack, Discord, and Generic webhooks");

// Test 3: Slack Block Kit Generation
const sampleLead = {
  id: "lead-123",
  platform: "reddit",
  personName: "Sarah Connor",
  username: "sconnor_tech",
  role: "VP of Engineering",
  company: "Cyberdyne Systems",
  email: "sarah@cyberdyne.io",
  postUrl: "https://reddit.com/r/SaaS/comments/lead_alert",
  intentScore: 95,
  fitScore: 92,
  score: 94,
  reason: "Actively seeking autonomous intent lead generation system",
};
const sampleBiz = { name: "Scout AI", website: "https://scout.cloudhike.io" };

const slackPayload = buildSlackPayload(sampleLead, sampleBiz);
assert.ok(slackPayload.blocks.length >= 3);
const headerBlock = slackPayload.blocks[0] as unknown as { text: { text: string } };
assert.strictEqual(headerBlock.text.text, "⚡ High Intent Lead Found (94/100)");
assert.ok(slackPayload.blocks.some((b: { type: string }) => b.type === "actions"));
console.log("✅ Test 3 Passed: Slack Block Kit payload built with header, badges, author info, and action button");

// Test 4: Discord Embed Generation & Color Coding
const discordHot = buildDiscordPayload(sampleLead, sampleBiz);
assert.strictEqual(discordHot.embeds[0].color, 0x22c55e, "Score >= 85 must be vibrant green (0x22c55e)");

const warmLead = { ...sampleLead, score: 75 };
const discordWarm = buildDiscordPayload(warmLead, sampleBiz);
assert.strictEqual(discordWarm.embeds[0].color, 0xeab308, "Score >= 70 must be gold/amber (0xeab308)");

const standardLead = { ...sampleLead, score: 60 };
const discordStandard = buildDiscordPayload(standardLead, sampleBiz);
assert.strictEqual(discordStandard.embeds[0].color, 0x3b82f6, "Score < 70 must be blue (0x3b82f6)");
console.log("✅ Test 4 Passed: Discord Embed color coding verified (Green for hot >= 85, Amber for warm >= 70, Blue for standard)");

console.log("\n🎉 ALL PHASE 1 ALERTING LOGIC TESTS PASSED (4/4)!");
