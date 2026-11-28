# Setup Guide: All APIs, Step by Step

This guide takes you from a fresh clone to a running app, with every API key it uses.
Plan on about 15 minutes for the required setup. Everything marked **optional** can wait.

| # | Service | Env vars | Required? | What breaks without it |
|---|---------|----------|-----------|------------------------|
| 1 | PostgreSQL | `DATABASE_URL`, `DIRECT_URL` | **Yes** | The app can't store users, businesses or leads |
| 2 | CloudHike Auth | `AUTH_URL`, `AUTH_PUBLISHABLE_KEY`, `AUTH_SECRET_KEY` | **Yes** | Nobody can sign up or sign in |
| 3 | Google Gemini AI | `GEMINI_API_KEY` (+ `GEMINI_*` options) | **Yes** | Business analysis and lead generation fail |
| 4 | Tavily | `TAVILY_API_KEY` | Optional | Web search falls back to DuckDuckGo |
| 5 | SearXNG | `SEARXNG_URL` | Optional | No last-resort search fallback |
| 6 | Hunter.io | `HUNTER_API_KEY` | Optional | Fewer emails found for leads |
| 7 | Reddit app | `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET` | Optional | Reddit search can fail if Reddit blocks your server's IP |
| 8 | GitHub token | `GITHUB_TOKEN` | Optional | GitHub issue search hits rate limits sooner |
| 9 | CloudHike Cloud Computer | `COMPUTERS_API_URL`, `COMPUTERS_API_KEY` | Optional | **Deep search** only runs the public-web phase |
| 10 | CloudHike Jobs | `JOBS_API_URL`, `JOBS_API_KEY`, `APP_URL` | Production only | Schedules don't run on their own; runs stay in-process |

> **Security:** Every key below is server-only. Put them in `.env.local` (already git-ignored).
> Never prefix them with `NEXT_PUBLIC_`, never commit them, and never paste them into client code.

---

## Step 0: Prerequisites

- **Node.js 20+** (`node -v`)
- **npm** (ships with Node)
- **Git**
- A **CloudHike.dev** account (free): <https://cloudhike.dev>. It provides auth, and can also host your database, cloud computer, and background jobs.

## Step 1: Install and create your env file

```bash
git clone <your-repo-url>
cd scout
npm install
cp .env.example .env.local
```

From here on, every value goes into **`.env.local`**.

---

## Step 2: PostgreSQL database (required)

The app uses Drizzle ORM with Postgres. Pick **one** option.

### Option A: CloudHike Postgres (easiest)

1. Sign in at <https://cloudhike.dev> and create a project (or open an existing one).
2. Deploy the **Database (Postgres)** service.
3. Open the project's environment/connection details and copy the connection string.
4. In `.env.local`:
   ```env
   DATABASE_URL=postgresql://...   # pooled connection, used by the app
   DIRECT_URL=postgresql://...     # direct connection, used by migrations
   ```
   If you're given only one URL, use it for both.

### Option B: Local Postgres

1. Install Postgres or run via Docker:
   ```bash
   docker run -d --name scout-db -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgres:16
   docker exec -it scout-db createdb -U postgres scout
   ```
2. In `.env.local`:
   ```env
   DATABASE_URL=postgresql://postgres:postgres@localhost:5432/scout
   DIRECT_URL=postgresql://postgres:postgres@localhost:5432/scout
   ```

### Apply the schema

```bash
npm run db:migrate
```

To browse your data with Drizzle Studio: `npm run db:studio`.

---

## Step 3: CloudHike Auth (required)

Handles email/password and Google sign-in. See [lib/auth.ts](lib/auth.ts).

1. In your CloudHike project, deploy the **Auth** service.
2. Copy its values from the project's environment page:
   ```env
   AUTH_URL=https://...
   AUTH_PUBLISHABLE_KEY=...
   AUTH_SECRET_KEY=...
   ```
3. **Google sign-in (optional):** Enable Google in the Auth settings and add redirect URLs:
   - `http://localhost:3000/auth/callback` (local)
   - `https://your-domain.com/auth/callback` (production)

Also set:
```env
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## Step 4: Google Gemini AI (required)

Gemini plans search queries, analyzes business websites, qualifies lead intent, and drafts outreach messages. See [lib/ai/gemini.ts](lib/ai/gemini.ts).

1. Go to [Google AI Studio](https://aistudio.google.com/) and create an API Key.
2. In `.env.local`:
   ```env
   GEMINI_API_KEY=AIzaSy...
   GEMINI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
   GEMINI_MODEL=gemini-3.8-flash
   GEMINI_TEMPERATURE=0.2
   GEMINI_VISION=true
   ```

**Checkpoint:** You can now run the app!

```bash
npm run dev
```

Open <http://localhost:3000>, sign up, add a business, and click **Generate leads**.

---

## Step 5: Tavily Web Search (optional, free tier)

Provides enhanced search results compared to DuckDuckGo fallback. See [lib/ai/tools/web-search.ts](lib/ai/tools/web-search.ts).

1. Sign up at <https://app.tavily.com>.
2. Copy the API key from the dashboard (starts with `tvly-`).
3. `TAVILY_API_KEY=tvly-...`

Search order: Tavily $\rightarrow$ DuckDuckGo HTML parser $\rightarrow$ SearXNG.

---

## Step 6: SearXNG (optional, self-hosted)

A last-resort search fallback you run yourself.
```bash
docker run -d --name searxng -p 8080:8080 searxng/searxng
```
`SEARXNG_URL=http://localhost:8080`

---

## Step 7: Hunter.io Email Finder (optional)

Used to find public corporate emails when no public email turns up in post text, bio, or the company `/contact` page. See [lib/ai/tools/find-email.ts](lib/ai/tools/find-email.ts).

1. Sign up at <https://hunter.io>.
2. Copy your API key:
   ```env
   HUNTER_API_KEY=...
   ```

---

## Step 8: Reddit App (optional)

Needed if Reddit blocks anonymous JSON search from your cloud server's IP address:

1. Sign in to Reddit $\rightarrow$ <https://www.reddit.com/prefs/apps>.
2. Create an app of type **script**.
3. In `.env.local`:
   ```env
   REDDIT_CLIENT_ID=...
   REDDIT_CLIENT_SECRET=...
   ```

---

## Step 9: GitHub Token (optional)

Raises GitHub issue search rate limits:
```env
GITHUB_TOKEN=github_pat_...
```

---

## Step 10: CloudHike Cloud Computer for Deep Search (optional)

**Deep search** drives an isolated Linux desktop running Google Chrome, allowing search across logged-in networks (LinkedIn, X, Instagram, Facebook). See [lib/computer/client.ts](lib/computer/client.ts).

1. In your CloudHike project, deploy the **Cloud Computer** service.
2. In `.env.local`:
   ```env
   COMPUTERS_API_URL=https://...
   COMPUTERS_API_KEY=...
   ```
3. Restart `npm run dev`, open **Connect socials**, start the computer, and log in to the desired platforms.

---

## Step 11: CloudHike Jobs for Production & Schedules (production only)

Local development runs the agent in-process using Next.js 16 `after()`. CloudHike Jobs is used in production:

```env
JOBS_API_URL=https://...
JOBS_API_KEY=...
APP_URL=https://your-domain.com
```

---

## Minimal `.env.local` to Get Started

```env
NEXT_PUBLIC_APP_URL=http://localhost:3000

DATABASE_URL=postgresql://postgres:postgres@localhost:5432/scout
DIRECT_URL=postgresql://postgres:postgres@localhost:5432/scout

AUTH_URL=https://...
AUTH_PUBLISHABLE_KEY=...
AUTH_SECRET_KEY=...

GEMINI_API_KEY=AIzaSy...
GEMINI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
GEMINI_MODEL=gemini-3.8-flash
```

---

## Troubleshooting

| Error / Symptom | Fix |
|---|---|
| `AUTH_URL is not set` | Add CloudHike Auth credentials to `.env.local` and restart `npm run dev` |
| `GEMINI_API_KEY is not set` | Add your Google AI Studio key to `.env.local` and restart the server |
| Gemini returns 404 or Invalid Model | Verify `GEMINI_MODEL=gemini-3.8-flash` in `.env.local` |
| Gemini returns 429 | Google AI Studio rate limit reached; upgrade tier or wait 60 seconds |
| `db:migrate` fails to connect | Check that Postgres is running and `DIRECT_URL` is correct |
| Deep search only runs web phase | `COMPUTERS_*` credentials missing or no social account is connected |
| Schedules never fire on their own | Expected on localhost. Use **Run now** or configure Step 11 in production |
