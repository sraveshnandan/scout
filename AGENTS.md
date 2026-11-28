<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

---

# Scout Agent Guidelines & Engineering Standards

## 1. Project Overview & Architecture
Scout is an autonomous AI Lead Generation & Intent Discovery Agent built with Next.js 16, React 19, Tailwind CSS v4, shadcn/ui, Drizzle ORM with PostgreSQL, and Google Gemini AI.

### Core Stack
- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **Database:** PostgreSQL with Drizzle ORM (`db/schema.ts`, `db/index.ts`)
- **LLM Engine:** Google Gemini via OpenAI-compatible endpoint (`lib/ai/gemini.ts`), default model `gemini-3.8-flash`
- **Auth:** CloudHike Auth (`lib/auth.ts`, session cookies)
- **Background Jobs:** In-process `after()` in development; CloudHike Jobs in production (`lib/jobs/runner.ts`)
- **Cloud Computer:** CloudHike Linux desktop with Chrome for deep social search (`lib/computer/client.ts`)

---

## 2. Mandatory Coding Conventions & Invariants

### A. Next.js 16 Asynchronous Request APIs
- In Server Components, Server Actions, and Route Handlers, always `await cookies()` and `await headers()`.
- Route parameters are promises in Next.js 16: `const { id } = await params;`.
- Use `after()` from `next/server` for background execution that continues after returning an HTTP response.

### B. LLM Engine (Google Gemini)
- The platform uses **Google Gemini** via `lib/ai/gemini.ts`.
- **Do NOT** re-introduce Moonshot/Kimi API keys, endpoints, or SDKs.
- Environment variables: `GEMINI_API_KEY`, `GEMINI_BASE_URL`, `GEMINI_MODEL`, `GEMINI_TEMPERATURE`, `GEMINI_VISION`.
- When requesting structured JSON, use `geminiJson(schema, system, user)` with Zod schema validation.
- All AI utilities are strictly server-only (`import "server-only"`).

### C. Public Data & Read-Only Safety Rules
- **Never auto-post, auto-comment, auto-follow, or auto-DM.** All generated outreach is stored as drafts for human review.
- The Cloud Computer agent (`lib/ai/computer-agent.ts`) operates under a strict click allowlist inside Chrome:
  - Allowed: Scrolling, going Back, clicking "Show more replies", "Load more comments", and post body text.
  - Forbidden: Any form inputs, messaging URLs, login inputs, Follow, Like, Reply, Repost, Connect, Message, Share.
- **Never attempt to defeat CAPTCHAs, 2FA, or login walls programmatically.** Use the Human-in-the-Loop mechanism: pause the agent loop, set `needsHuman = true`, and notify the user to take over the live preview.
- **Never guess or invent email addresses.** Extract only from visible text/bio, official `/contact`, `/about`, `/team` pages on verified company domains, or Hunter.io API.

### D. Race-Safe Quota Management
- Quota checks and run creations must be executed inside a database transaction holding a PostgreSQL advisory transaction lock:
  ```ts
  await lockLeadQuota(tx, userId);
  ```
- Free plan: 2 searches/day, 5 leads per search. Pro plan: 10 searches/day, unlimited leads per search (safety ceiling of 100 via `PRO_MAX_LEADS_PER_RUN`).

---

## 3. The 5 Core Services & Implementation Protocol

When implementing new features, refer to [PRD.md](file:///home/sarvesh/Projects/scout/PRD.md) and implement them according to the 5 progressive phases:

1. **Phase 1: Real-Time Speed-to-Lead Alerting:**
   - Webhook triggers for Slack, Discord, and Telegram when a lead with score $\ge 80$ is qualified.
2. **Phase 2: Anti-Shadowban Guard & Help-First Ghostwriting:**
   - Subreddit rule check + 90/10 community value prompt architecture.
3. **Phase 3: 1-Click Pipeline Sync & CRM Export:**
   - CSV/JSON download + 1-click push to Smartlead, Instantly, and HubSpot.
4. **Phase 4: Signal-Stacking & B2B De-Anonymization:**
   - Reverse-engineering social usernames to verified company decision-makers and domains.
5. **Phase 5: Cloud Computer Performance Optimization:**
   - Intelligent turn budgeting to stop immediately when lead cap is satisfied.

---

## 4. Verification Protocol Before Submitting Code

Before considering any task complete, you must run:
1. `npm run lint` — Must exit with 0 errors and 0 warnings.
2. `npx tsc --noEmit` — Must exit with 0 TypeScript compilation errors.
3. Keep all existing features intact when adding new capabilities.
