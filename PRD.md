# Product Requirements Document (PRD): Scout — Autonomous AI Lead Generation & Intent Radar

**Version:** 2.0  
**Status:** In Progress / Active Roadmap  
**Target Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Drizzle ORM + PostgreSQL, Google Gemini AI, CloudHike (Auth, Jobs, Cloud Computer)

---

## 1. Executive Summary & Vision

**Scout** is an autonomous AI-powered lead generation and intent discovery platform built for B2B founders, agencies, and outbound sales teams. 

Instead of traditional, static contact databases (Apollo, ZoomInfo) that rely on cold firmographics, Scout identifies prospects at the exact moment of **active buying intent** across social and developer communities:
- **Public Communities:** Reddit, Hacker News, Bluesky, GitHub Issues, and the broader web.
- **Walled Gardens (via Cloud Computer):** Logged-in discussions across X (Twitter), LinkedIn, Instagram, and Facebook.

### Core Philosophy: "Public, Read-Only & Zero-Spam"
1. **Zero Bot Spamming:** Scout never auto-posts, follows, likes, or DMs from a user's account. It qualifies leads and drafts contextual outreach; the human reviews, copies, or pushes with one click.
2. **Never Guess Emails:** Emails are extracted only from public bios/posts, official company `/contact`, `/about`, and `/team` pages, or verified via Hunter.io.
3. **Respect Communities:** Outreach drafts follow the **90/10 community value rule** (90% helpful advice, 10% transparent tool disclosure) to completely avoid account bans and shadowbans.

---

## 2. Market Pain Points & The 5 Core Services

Following the shutdown of GummySearch and the rise of noise in generic social listening tools (Octolens, Syften, Devi), B2B operators face 5 fatal problems. Scout solves **98% of these problems** through 5 core product services:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          THE 5 CORE SERVICE PILLARS                         │
├─────────────────────────────────────────────────────────────────────────────┤
│ 1. Real-Time Intent Radar & Speed-to-Lead Alerting (Be first in the thread) │
│ 2. Signal Stacking & B2B De-Anonymization (Turn usernames into real buyers) │
│ 3. Stealth "Help-First" Ghostwriter & Anti-Ban Shield (Safe outreach)      │
│ 4. Deep Social Co-Pilot via Cloud Computer (Access walled gardens)          │
│ 5. 1-Click Outbound Pipeline & CRM Sync (Zero manual copy-pasting)          │
└─────────────────────────────────────────────────────────────────────────────┘
```

| # | Service Pillar | The Real Problem Solved | Scout's Solution |
|---|---|---|---|
| **1** | **Real-Time Intent Radar & Instant Alerting** | **Speed-to-lead failure.** Social buying windows close in 15–60 minutes. Checking a dashboard once a day means missing the window. | Sub-5-minute webhook push notifications (Slack, Discord, Telegram) with hot score badge ($\ge 80$) and direct 1-click thread link. |
| **2** | **Signal Stacking & B2B De-Anonymization** | **The anonymous lead dead-end.** Finding a Reddit pain point is useless if you don't know who the person or company is. | Enriches anonymous usernames by correlating bio links, GitHub/personal domains, and company team pages with verified corporate emails and ICP fit. |
| **3** | **Anti-Ban Shield & "Help-First" Ghostwriter** | **Account bans, shadowbans & AI cringe.** Direct promo links get accounts banned on Reddit; robotic AI replies get downvoted. | Audits subreddit self-promotion rules; generates 100% human-sounding drafts structured as 90% direct value / 10% transparent disclosure. |
| **4** | **Deep Social Co-Pilot (Cloud Computer)** | **Walled gardens.** 70% of B2B discussions on LinkedIn and X are hidden behind logins and aggressive scraping blocks. | Automated Linux + Chrome desktop session driven under a strict click allowlist, featuring Human-in-the-Loop takeover for CAPTCHAs and 2FA. |
| **5** | **1-Click Pipeline & CRM Sync** | **Workflow friction.** Sinking time copying and pasting leads from a dashboard into email sequencers. | 1-click sync into cold email tools (Instantly, Smartlead) and CRMs (HubSpot, Notion, Webhooks) alongside CSV/JSON export. |

---

## 3. Preserved Platform Capabilities (Do Not Break)

The following existing, battle-tested features remain the foundation of Scout and will be preserved:

1. **Autonomous Business Profiler (`lib/ai/business-agent.ts`):**
   - Crawls up to 6 pages (home, pricing, features, about, blog) via Cheerio.
   - Streams live progress via Server-Sent Events (`POST /api/business`).
   - Extracts structured ICP: target audience, roles, company size, pain points, conversational keywords, competitors, and pricing.
2. **Dual-Mode Execution Engine:**
   - **Quick Search:** Fast public web search across Reddit, Hacker News (Algolia), Bluesky (XRPC), GitHub issues, and Tavily/DuckDuckGo.
   - **Deep Search:** 2-phase unified run combining public web (~90s) with Cloud Computer browsing (up to 40 turns).
3. **CloudHike Virtual Cloud Computer (`lib/computer/client.ts`):**
   - Headless Linux + Chrome desktop per user.
   - Persistent Chrome sign-in profiles for X, LinkedIn, Instagram, Reddit, and Facebook.
   - Human-in-the-loop modal when login walls, CAPTCHAs, or 2FA occur.
4. **Plans & Race-Safe Advisory Locks (`lib/plans.ts`):**
   - **Free Plan:** 2 searches/day, 5 leads per search cap.
   - **Pro Plan:** 10 searches/day, unlimited leads per search (100 technical safety ceiling), up to 5 active recurring schedules.
   - PostgreSQL advisory transaction locks (`pg_advisory_xact_lock(hashtext('lead-quota:' || userId))`) preventing quota race conditions.
5. **Dual Background Runner (`lib/jobs/runner.ts`):**
   - **Local Dev:** Executes in-process with Next.js `after()`, returning HTTP 202 immediately.
   - **Production:** Dispatches to CloudHike Jobs with HMAC-SHA256 signature verification (`x-cloudhike-signature`).
6. **Frontend Real-Time HUD (`components/app/lead-run-provider.tsx`):**
   - Floating persistent progress card surviving page transitions.
   - Live thought streaming (max 120 chars), progress bar, time budget countdown, and real-time lead previews.

---

## 4. Detailed Feature Specifications & Implementation Roadmap

We will implement the new features in **5 progressive phases**, preserving all existing workflows while systematically unlocking the 5 core services.

### Phase 1: Real-Time Speed-to-Lead Alerting (Slack / Discord / Telegram Webhooks)
*Goal: Notify users immediately when high-intent leads are found, eliminating dashboard dependency.*

- **Database Schema Changes:**
  - Add `lead_alerts` or `user_settings` table / columns:
    - `userId`: integer FK
    - `webhookUrl`: text (Slack Incoming Webhook, Discord Webhook, or generic URL)
    - `webhookType`: enum (`slack`, `discord`, `generic`)
    - `minScore`: integer (default 80 — hot leads only)
    - `notifyOnEmailFound`: boolean (default true)
    - `enabled`: boolean (default true)
- **Engine Updates (`lib/ai/lead-agent.ts` & `lib/ai/computer-agent.ts`):**
  - When a lead is saved and scored $\ge \text{minScore}$, dispatch an asynchronous webhook payload.
  - Payload formatting:
    - Slack: Rich Block Kit card with platform badge, author name, fit score badge, post excerpt, drafted reply preview, and an actionable `[Open Thread & Reply]` button.
    - Discord: Rich embed with color-coded severity (Green = Hot Lead $\ge 85$, Yellow = Good Lead $\ge 70$).
- **UI Updates:**
  - Add **Alerts & Integrations** tab in settings or dashboard where users can paste their Slack/Discord webhook URL and test it with a "Send test alert" button.

### Phase 2: Anti-Shadowban Guard & "Help-First" Ghostwriting Engine
*Goal: Ensure outreach comments look 100% human, follow community rules, and protect user accounts from bans.*

- **Subreddit Rule & Policy Inspector (`lib/ai/tools/community.ts`):**
  - When scraping Reddit, fetch the subreddit's sidebar rules (`/r/{subreddit}/about.json`).
  - Flag if the community explicitly forbids links, self-promotion, or requires minimum karma.
- **Prompt Architecture Overhaul (`lib/ai/lead-agent.ts` & `prompts`):**
  - Revise the reply prompt from standard sales pitches to the **90/10 Help-First Formula**:
    - **Paragraph 1:** Concrete, technically sound advice that directly answers the poster's problem without mentioning any product.
    - **Paragraph 2:** Optional, transparent disclaimer (*"Full disclosure: I built [Tool], which automates this exact step if you want to save time. Otherwise, the manual solution above works!"*).
    - If subreddit bans links: output text-only draft and recommend sending the conversational DM draft instead.
- **UI Warning Card in Leads Table:**
  - Add a "Community Safety Tip" badge above the draft (e.g., *"r/SaaS bans commercial links — use the text-only reply or reach out via DM"*).

### Phase 3: 1-Click Pipeline Sync & CSV/CRM Export
*Goal: Move leads from Scout into outreach tools with zero manual copy-pasting.*

- **Export API (`app/api/leads/export/route.ts`):**
  - Support `GET /api/leads/export?format=csv&businessId=...` and `?format=json`.
  - Export fields: Name, Username, Platform, Post URL, Post Excerpt, Intent Score, Fit Score, Role, Company, Company Domain, Verified Email, Email Confidence, Reply Draft, DM Draft, Cold Email Subject & Body.
- **Outbound Webhook Connectors (`lib/integrations/outbound.ts`):**
  - Add 1-click push to **Smartlead** and **Instantly** via API key:
    - Automatically creates a lead in the user's chosen campaign with the pre-drafted personalized subject and body.
  - Generic Webhook export (for Zapier / Make / HubSpot integration).
- **UI Action:**
  - Add an **Export** dropdown button on the Leads page (`[Export CSV]`, `[Push to Smartlead]`, `[Copy JSON]`).

### Phase 4: Signal-Stacking & B2B Profile De-Anonymization
*Goal: Convert anonymous Reddit / X usernames into verified decision-makers with corporate emails.*

- **Enrichment Pipeline (`lib/ai/tools/find-email.ts` & `lib/ai/enrichment.ts`):**
  - Step 1: Detect external profile links in author's Reddit/X bio (personal website, GitHub, Substack, LinkedIn).
  - Step 2: Extract real name and company domain from linked properties.
  - Step 3: Match against company domain `/team` or Hunter.io API to identify verified work email.
  - Step 4: Enrich lead record with `companyDomain`, `role`, and `emailConfidence` score (0–100%).
- **UI Badges:**
  - Display "De-Anonymized Lead" badge showing the trail: `u/alex_dev` $\rightarrow$ `Alex Mercer (CTO @ FinScale)` $\rightarrow$ `alex@finscale.io`.

### Phase 5: Cloud Computer Performance Optimization & Headless Mode
*Goal: Make Deep Search faster, cheaper, and more resilient.*

- **Targeted Deep Prospecting:**
  - Shift Cloud Computer away from generic browsing to **high-yield targets only**:
    1. Competitor post comments on LinkedIn / X.
    2. Specific keyword search results in logged-in groups.
- **Timeout & Cost Control:**
  - Implement intelligent turn budgeting: terminate the computer session the exact second the per-search lead cap is reached, preserving CloudHike credits.

---

## 5. Non-Functional Requirements & Security

1. **Zero Hallucination Tolerance:** The agent must never invent links, user handles, or emails. URLs must exist in the crawled DOM.
2. **Server-Only Secrets:** All third-party tokens (`GEMINI_API_KEY`, `AUTH_SECRET_KEY`, `HUNTER_API_KEY`, `COMPUTERS_API_KEY`, `JOBS_API_KEY`) must remain on the server with `import "server-only"`.
3. **Concurrency & Race Conditions:** Quotas must remain protected by Postgres advisory transaction locks across all manual, scheduled, and webhook-driven triggers.
4. **Framework Compliance:** All asynchronous request APIs must strictly adhere to Next.js 16 conventions (`await cookies()`, `after()` background execution).

---

## 6. Definition of Done (DoD) per Phase

- [x] **Phase 1 Complete:** A lead generated with score $\ge 80$ automatically fires a formatted card to a configured Slack/Discord webhook within 10 seconds of qualification.
- [x] **Phase 2 Complete:** Outreach drafts score $<10\%$ on commercial spam indicators, respect subreddit rules, and show community safety advice.
- [x] **Phase 3 Complete:** Users can download a clean CSV of all leads or trigger a 1-click webhook push to their outbound campaign.
- [x] **Phase 4 Complete:** Anonymous social posts with identifiable bio links successfully resolve to named B2B leads with corporate domains.
- [x] **Phase 5 Complete:** Cloud Computer deep searches stop immediately once target leads are gathered, keeping computer time under 3 minutes per run.
