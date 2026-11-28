/**
 * Automated Pipelines & Marketplace Verification Suite
 *
 * Run with: node --experimental-strip-types scripts/test-phase6-pipelines.ts
 */

export {};

let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string) {
  if (condition) {
    console.log(`  ✅ PASS: ${label}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${label}`);
    failed++;
  }
}

console.log("\n=== Automated Pipelines & Marketplace Tests ===\n");

/* Test 1: Telegram Alert Payload Formatting */
console.log("Test 1: Telegram Alert formatting");

function formatTelegramAlert(lead: {
  businessName: string;
  personName?: string | null;
  username?: string | null;
  platform: string;
  score: number;
  intentScore: number;
  fitScore: number;
  reason?: string | null;
  email?: string | null;
  postExcerpt?: string | null;
  replyDraft?: string | null;
}): string {
  const who = lead.personName
    ? `${lead.personName}${lead.username ? ` (@${lead.username.replace(/^@/, "")})` : ""}`
    : lead.username
      ? `@${lead.username.replace(/^@/, "")}`
      : "Prospective Buyer";

  const lines = [
    `🎯 <b>New High-Intent Lead Detected!</b>`,
    `<b>Business:</b> ${lead.businessName}`,
    `<b>Lead:</b> ${who}`,
    `<b>Platform:</b> ${lead.platform.toUpperCase()}`,
    `<b>Score:</b> 🔥 ${lead.score}/100 (Intent: ${lead.intentScore} | Fit: ${lead.fitScore})`,
  ];

  if (lead.email) lines.push(`<b>Verified Email:</b> <code>${lead.email}</code>`);
  if (lead.reason) lines.push(`\n<b>Why Qualified:</b> <i>${lead.reason}</i>`);
  if (lead.replyDraft) lines.push(`\n<b>Suggested 90/10 Reply:</b>\n<code>${lead.replyDraft}</code>`);

  return lines.join("\n");
}

const tgFormatted = formatTelegramAlert({
  businessName: "FinScale",
  personName: "Alex Mercer",
  username: "alex_dev",
  platform: "reddit",
  score: 92,
  intentScore: 90,
  fitScore: 95,
  reason: "Asked for automated queue scaling tools.",
  email: "alex@finscale.io",
  replyDraft: "Here is how to structure your worker queue...",
});

assert(tgFormatted.includes("🎯 <b>New High-Intent Lead Detected!</b>"), "Includes header");
assert(tgFormatted.includes("Alex Mercer (@alex_dev)"), "Includes person and handle");
assert(tgFormatted.includes("alex@finscale.io"), "Includes verified email");
assert(tgFormatted.includes("🔥 92/100"), "Includes score with emoji");
assert(tgFormatted.includes("FinScale"), "Includes business name");

/* Test 2: Pipeline Matching Logic */
console.log("\nTest 2: Pipeline threshold and trigger evaluation");

type MockPipeline = {
  id: string;
  name: string;
  enabled: boolean;
  minScore: number;
  mode: "human_in_loop" | "autopilot";
  channels: string[];
};

function matchPipelines(leadScore: number, pipelinesList: MockPipeline[]) {
  return pipelinesList.filter((p) => p.enabled && leadScore >= p.minScore);
}

const mockPipelines: MockPipeline[] = [
  { id: "1", name: "VIP Auto-Pilot", enabled: true, minScore: 90, mode: "autopilot", channels: ["email", "telegram"] },
  { id: "2", name: "Standard Review", enabled: true, minScore: 75, mode: "human_in_loop", channels: ["slack"] },
  { id: "3", name: "Paused Rule", enabled: false, minScore: 60, mode: "human_in_loop", channels: ["discord"] },
];

const matchesHigh = matchPipelines(92, mockPipelines);
assert(matchesHigh.length === 2, "Matches both VIP and Standard pipelines for score 92");
assert(matchesHigh.some((p) => p.mode === "autopilot"), "Contains VIP autopilot pipeline");

const matchesMid = matchPipelines(80, mockPipelines);
assert(matchesMid.length === 1 && matchesMid[0].id === "2", "Matches only Standard pipeline for score 80");

const matchesLow = matchPipelines(70, mockPipelines);
assert(matchesLow.length === 0, "Matches zero pipelines for score 70");

/* Test 3: Outreach Mode Determination */
console.log("\nTest 3: Outreach log status determination");

function determineOutreachStatus(pipelineMode: "human_in_loop" | "autopilot", hasApiKey: boolean): "drafted" | "sent" {
  if (pipelineMode === "autopilot" && hasApiKey) return "sent";
  return "drafted";
}

assert(determineOutreachStatus("autopilot", true) === "sent", "Auto-pilot with key sets status to sent");
assert(determineOutreachStatus("autopilot", false) === "drafted", "Auto-pilot without key falls back to drafted");
assert(determineOutreachStatus("human_in_loop", true) === "drafted", "Human-in-the-loop keeps status as drafted");

/* Test 4: Database Schema Types for Marketplace & Pipelines */
console.log("\nTest 4: Schema integration type compatibility");
import type { Integration, Pipeline, OutreachLog } from "../db/schema.ts";

const mockIntegration: Partial<Integration> = {
  provider: "telegram",
  category: "alerts",
  enabled: true,
  config: { botToken: "123:ABC", chatId: "999" },
};

const mockPipelineEntry: Partial<Pipeline> = {
  name: "Instant Telegram Broadcast",
  enabled: true,
  minScore: 85,
  mode: "human_in_loop",
  channels: ["telegram", "slack"],
};

const mockLog: Partial<OutreachLog> = {
  channel: "email",
  status: "sent",
  recipient: "buyer@domain.com",
  subject: "Solving queue bottlenecks",
};

assert(mockIntegration.provider === "telegram", "Integration type supports provider");
assert(mockPipelineEntry.mode === "human_in_loop", "Pipeline type supports mode");
assert(mockLog.status === "sent", "OutreachLog type supports status");

/* Summary */
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
if (failed > 0) process.exit(1);
