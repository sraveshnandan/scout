"use server";

import { z } from "zod";
import { geminiJson } from "@/lib/ai/gemini";

const FaqResponseSchema = z.object({
  answer: z
    .string()
    .describe(
      "A concise, authoritative 2-3 sentence answer explaining RadarOps's specific features, architecture, safety rules, or pricing."
    ),
  topic: z
    .string()
    .describe(
      "A concise 1-3 word topic tag, e.g. 'Account Safety', 'Domain Protection', 'Pricing & Quota', 'B2B De-Anonymization', 'Integrations', 'Inbound Replies'."
    ),
});

const SCOUT_KNOWLEDGE_BASE = `
You are the official RadarOps AI Interactive Assistant. Answer prospective and existing customer questions about RadarOps accurately, transparently, and concisely.

ABOUT SCOUT:
- RadarOps is an autonomous AI Lead Generation & Intent Discovery Agent built with Next.js 16, React 19, Tailwind CSS v4, and Google Gemini AI.
- What it does: RadarOps listens 24/7 on public platforms (Reddit, Hacker News, X / Twitter, GitHub issues, and the open web) to intercept buyers actively discussing problems, asking for recommendations, or expressing dissatisfaction with competitors (e.g. HubSpot, Apollo, ZoomInfo).

CORE CAPABILITIES:
1. Signal Radar Listening: Formulates 8-12 intent-driven search queries based on your business description and monitors social discussions 24/7.
2. Gemini Intent Scoring: Every post is analyzed and scored 0-100 by Google Gemini. Filters out noise and flags buyers with urgent intent, budget authority, and immediate need (threshold typically >= 80).
3. B2B Signal-Stacking & De-Anonymization: Unmasks pseudonymous social handles (e.g. u/growth_dan) to the real person, job title, company name, and verified official business email directly from public profiles and verified domains. Never guesses or invents email addresses.
4. 90/10 Help-First Formula & Anti-Shadowban Guard: RadarOps analyzes community rules (e.g., subreddit rules banning self-promotion or external links). Outbound copy is crafted with 90% genuinely helpful advice and 10% soft recommendation, protecting brand reputation and yielding 35%-48% positive reply rates.
5. Public Data & Read-Only Safety Rules: RadarOps NEVER auto-posts, auto-comments, or auto-DMs on social media accounts. RadarOps only monitors public data and prepares drafts or sends emails via connected email providers. Users never risk having their social accounts shadowbanned.
6. Automated Pipelines & Marketplace: Connects to Telegram, Slack, and Discord for instant real-time alerts (<3 min speed-to-lead). Connects with email dispatchers (Resend, SendGrid) and sequencers (Smartlead, Instantly, HubSpot) for 1-click dispatch or automated sequence triggering.
7. Custom Email Templates & Inbound Reply Tracking: Users can use either RadarOps's AI 90/10 generated draft or custom templates using variables like {{first_name}}, {{company}}, {{reason}}. Inbound replies trigger webhooks that instantly update lead status to 'Replied' and send urgent high-priority alerts to Telegram/Slack.

PRICING & PLANS:
- Free Starter: $0 forever. Includes 2 manual searches per day, 5 qualified leads per search, Reddit/HN/X listening, 90/10 AI outreach ghostwriter, and CSV/JSON export. No credit card required.
- Pro Radar: $49/month ($39/month billed annually). Includes 10 searches per day, 24/7 background radar, up to 100 leads per search, real-time Telegram/Slack/Discord alerts, automated pipelines, inbound reply webhooks, and 1-click CRM sync.

GUIDELINES:
- Give direct, crisp answers (2-3 sentences max).
- Be polite, professional, confident, and factual.
- If a question is not about RadarOps, politely reframe it in the context of how RadarOps helps B2B lead generation and outbound sales.
`;

export async function askFaqQuestionAction(question: string): Promise<{
  success: boolean;
  answer?: string;
  topic?: string;
  error?: string;
}> {
  const trimmed = question?.trim();
  if (!trimmed) {
    return { success: false, error: "Please enter a question to ask RadarOps." };
  }
  if (trimmed.length > 300) {
    return { success: false, error: "Question is too long (maximum 300 characters)." };
  }

  try {
    const result = await geminiJson(
      FaqResponseSchema,
      SCOUT_KNOWLEDGE_BASE,
      `User question: "${trimmed}"`
    );

    if (!result?.answer) {
      return {
        success: true,
        answer:
          "RadarOps monitors public communities like Reddit, Hacker News, and X 24/7 to discover buyers actively seeking solutions, scores their purchase intent with Google Gemini, and drafts 90/10 help-first outreach without risking social account bans.",
        topic: "General Overview",
      };
    }

    return {
      success: true,
      answer: result.answer,
      topic: result.topic || "Platform FAQ",
    };
  } catch (err) {
    console.error("[askFaqQuestionAction] Error querying Gemini:", err);
    return {
      success: false,
      error: "Unable to process question right now. Please try again in a moment.",
    };
  }
}
