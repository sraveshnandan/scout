# Scout — Autonomous AI Lead Generator & Intent Radar

Next.js 16 · Drizzle + Postgres · Google Gemini AI · CloudHike.

Scout is an autonomous AI agent platform that scans live community conversations across **Reddit, Hacker News, Bluesky, GitHub Issues, the Web**, and logged-in social networks (**X, LinkedIn, Instagram, Facebook**) to find high-intent B2B buying signals.

---

## Quick Setup

> First time here? Follow **[SETUP.md](SETUP.md)** for step-by-step instructions on getting every API key.
> Refer to **[PRD.md](PRD.md)** for our comprehensive product specification and 5-phase feature roadmap.

```bash
npm install
cp .env.example .env.local   # fill in DATABASE_URL, AUTH_*, GEMINI_*
npm run db:migrate           # applies migrations
npm run dev
```

---

## How Scout Works

### 1. Business Profiling Agent
When a user adds their business URL, an AI research agent (`lib/ai/business-agent.ts`) crawls up to 6 high-value pages (home, pricing, features, about, blog) via Server-Sent Events (SSE). It extracts an Ideal Customer Profile (ICP), conversational buying-intent search keywords, pain points, pricing models, and competitors.

### 2. Lead Generation (Two Search Modes)
Clicking **Generate leads** triggers the background research agent:

1. **Plans 8–12 buyer-style queries** tailored to real customer conversations.
2. **Searches public sources:**
   - Reddit (`/search.json`), Hacker News (Algolia), Bluesky (XRPC API), GitHub issues, and Web Search (Tavily $\rightarrow$ DuckDuckGo HTML parser $\rightarrow$ SearXNG).
3. **Qualifies leads with Gemini:** Evaluates intent score, fit score (0–100), and provides a 1-sentence justification.
4. **Verifies public emails:** Inspects post/bio $\rightarrow$ company `/contact`, `/about`, `/team` pages $\rightarrow$ Hunter.io (never guessed or hallucinated).
5. **Drafts personalized outreach:**
   - Helpful, community-first comment draft ($\le 80$ words) adhering to the 90/10 value rule.
   - Conversational direct message ($\le 60$ words).
   - Cold email with subject and body (only when a verified email is discovered).

### 3. Deep Search (Cloud Computer)
**Generate leads → Deep search** executes a 2-phase unified run within a 5-minute budget:
1. **Public Web (~90 s):** Fast crawl across public communities.
2. **Cloud Computer (Remaining time, up to 40 turns):** Connects to a dedicated [CloudHike Cloud Computer](https://cloudhike.dev/docs/md/computers) (Linux + Chrome) where the user is signed into X, LinkedIn, Instagram, Reddit, or Facebook.
   - Navigates search queries directly, scrolls results, and opens promising posts.
   - Expands comment threads via a strict Chrome click allowlist (only clicks "Show more replies" and post text).
   - **Read-Only by Design:** It never likes, follows, comments, DMs, or types into inputs.
   - **Human in the Loop:** On login walls, CAPTCHAs, or 2FA, the agent pauses up to 2 minutes, notifies the user via an amber HUD, and allows manual takeover via an interactive preview iframe.

---

## The 5 Core Services Roadmap

Based on extensive market research addressing common pitfalls in intent-based lead gen, Scout is delivering 5 core services (see [PRD.md](PRD.md)):

1. **Real-Time Speed-to-Lead Alerting:** Immediate webhook alerts (Slack, Discord, Telegram) for hot leads ($\ge 80$ score).
2. **Signal Stacking & B2B De-Anonymization:** Converting anonymous social posts into verified decision-makers with corporate emails.
3. **Anti-Shadowban & "Help-First" Ghostwriting:** Automated subreddit rule checks and 90/10 value-first draft formatting to eliminate spam flags.
4. **Deep Social Co-Pilot:** Human-in-the-loop autonomous desktop browsing for gated platforms (LinkedIn, X, Facebook).
5. **1-Click Pipeline Sync:** Direct export to Instantly, Smartlead, HubSpot, and CSV.

---

## Background Runner Architecture

**Local development runs in-process; production uses CloudHike Jobs.**

- **Local (Default):** `POST /api/leads/generate` creates the run and executes it via Next.js 16's `after()`, returning HTTP 202 immediately while the agent runs in the background. No tunnel needed.
- **Production:** When `NODE_ENV=production` and `JOBS_API_URL`, `JOBS_API_KEY`, and `APP_URL` are set, the run is dispatched to [CloudHike Jobs](https://cloudhike.dev/docs/md/jobs) (`POST /api/jobs/lead-agent`) with HMAC-SHA256 signature verification (`x-cloudhike-signature`).
- Stale runs (>7 min queued/running) are automatically marked failed to release quota slots.

---

## Plans & Quotas

- **Free Plan:** 2 searches per day, 5 leads per search cap.
- **Pro Plan:** 10 searches per day, unlimited leads per search (`PRO_MAX_LEADS_PER_RUN = 100` safety ceiling), up to 5 recurring schedules.
- **Race-Safe Enforcement:** Quota checks use PostgreSQL advisory transaction locks (`pg_advisory_xact_lock`) to prevent concurrent quota abuse.
- **Schedules:** Pro users can schedule automatic recurring searches (Daily, Weekdays, Weekly) in their IANA timezone.
