import "server-only";
import {
  BOT_UA,
  cached,
  clip,
  getJson,
  log,
  stripHtml,
  throttle,
  type SourceResult,
  type ToolContext,
} from "@/lib/ai/tools/shared";
import { webSearch } from "@/lib/ai/tools/web-search";

const DAY = 86_400;

/* ---------- reddit_search ---------- */

type RedditTimeframe = "hour" | "day" | "week" | "month" | "year" | "all";

type RedditListing = {
  data?: {
    children?: {
      data: {
        title: string;
        selftext?: string;
        permalink: string;
        author: string;
        created_utc: number;
        subreddit: string;
        over_18?: boolean;
        stickied?: boolean;
      };
    }[];
  };
};

export function redditSearch(
  ctx: ToolContext,
  query: string,
  timeframe: RedditTimeframe = "month",
  subreddit?: string | null
): Promise<SourceResult[]> {
  const sub = subreddit?.replace(/^\/?r\//i, "").replace(/[^A-Za-z0-9_]/g, "") || null;
  const t = (["hour", "day", "week", "month", "year", "all"] as const).includes(timeframe) ? timeframe : "month";

  return cached(ctx, `reddit_search:${sub ?? ""}:${t}:${query.toLowerCase()}`, [], async () => {
    const params = new URLSearchParams({ q: query, sort: "relevance", t, limit: "25", raw_json: "1" });
    if (sub) params.set("restrict_sr", "1");
    const path = sub ? `/r/${sub}/search` : "/search";

    let data: RedditListing | null = null;
    // 1. Public JSON (Reddit blocks it from some IPs / hosting providers).
    try {
      await throttle("www.reddit.com", 6_000, ctx.signal);
      data = await getJson<RedditListing>(`https://www.reddit.com${path}.json?${params}`, {
        signal: ctx.signal,
        headers: { "user-agent": BOT_UA, accept: "application/json" },
      });
    } catch (err) {
      if (ctx.signal?.aborted) throw err;
      log("reddit_search", "public JSON unavailable", err);
    }
    // 2. Optional app-only OAuth (read-only, no user login) when REDDIT_CLIENT_ID/SECRET are set.
    if (!data) {
      const token = await redditAppToken(ctx.signal).catch((err) => {
        log("reddit_search", "app-only OAuth unavailable", err);
        return null;
      });
      if (token) {
        await throttle("oauth.reddit.com", 1_000, ctx.signal);
        data = await getJson<RedditListing>(`https://oauth.reddit.com${path}?${params}`, {
          signal: ctx.signal,
          headers: { "user-agent": BOT_UA, authorization: `Bearer ${token}`, accept: "application/json" },
        });
      }
    }
    // 3. Last resort: a site:reddit.com web search (snippets only, counts toward the web budget).
    if (!data) {
      const results = await webSearch(ctx, query, sub ? `reddit.com/r/${sub}` : "reddit.com");
      return results.filter((r) => r.platform === "reddit" && /\/comments\//.test(r.url));
    }

    return (data.data?.children ?? [])
      .map((c) => c.data)
      .filter((p) => !p.over_18 && !p.stickied && p.author && !["[deleted]", "AutoModerator"].includes(p.author))
      .map((p) => ({
        platform: "reddit" as const,
        url: `https://www.reddit.com${p.permalink}`,
        title: `r/${p.subreddit}: ${p.title}`,
        text: clip(p.selftext?.trim() || p.title, 2000),
        author: p.author,
        authorUrl: `https://www.reddit.com/user/${p.author}`,
        postedAt: new Date(p.created_utc * 1000).toISOString(),
      }));
  });
}

let redditToken: { value: string; expires: number } | null = null;

async function redditAppToken(signal?: AbortSignal) {
  const id = process.env.REDDIT_CLIENT_ID;
  const secret = process.env.REDDIT_CLIENT_SECRET;
  if (!id || !secret) return null;
  if (redditToken && redditToken.expires > Date.now() + 60_000) return redditToken.value;
  const data = await getJson<{ access_token?: string; expires_in?: number }>("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    signal,
    headers: {
      "user-agent": BOT_UA,
      authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!data.access_token) return null;
  redditToken = { value: data.access_token, expires: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return redditToken.value;
}

/* ---------- hn_search (Algolia, last 30 days) ---------- */

type HnHits = {
  hits?: {
    objectID: string;
    title?: string | null;
    story_title?: string | null;
    story_text?: string | null;
    comment_text?: string | null;
    author: string;
    created_at: string;
  }[];
};

export function hnSearch(ctx: ToolContext, query: string): Promise<SourceResult[]> {
  return cached(ctx, `hn_search:${query.toLowerCase()}`, [], async () => {
    await throttle("hn.algolia.com", 500, ctx.signal);
    const since = Math.floor(Date.now() / 1000) - 30 * DAY;
    const params = new URLSearchParams({
      query,
      tags: "(story,comment)",
      numericFilters: `created_at_i>${since}`,
      hitsPerPage: "25",
    });
    const data = await getJson<HnHits>(`https://hn.algolia.com/api/v1/search_by_date?${params}`, {
      signal: ctx.signal,
    });
    return (data.hits ?? []).map((h) => {
      const body = stripHtml(h.comment_text ?? h.story_text ?? "");
      return {
        platform: "hackernews" as const,
        url: `https://news.ycombinator.com/item?id=${h.objectID}`,
        title: h.title ?? (h.story_title ? `Comment on: ${h.story_title}` : "Hacker News comment"),
        text: clip(body || h.title || "", 2000),
        author: h.author,
        authorUrl: `https://news.ycombinator.com/user?id=${encodeURIComponent(h.author)}`,
        postedAt: h.created_at,
      };
    });
  });
}

/* ---------- bluesky_search (public AppView, no auth) ---------- */

type BskyPosts = {
  posts?: {
    uri: string;
    author: { handle: string; displayName?: string; description?: string };
    record: { text?: string; createdAt?: string };
    indexedAt?: string;
  }[];
};

export function blueskySearch(ctx: ToolContext, query: string): Promise<SourceResult[]> {
  return cached(ctx, `bluesky_search:${query.toLowerCase()}`, [], async () => {
    const params = new URLSearchParams({
      q: query,
      limit: "25",
      sort: "latest",
      since: new Date(Date.now() - 30 * 86_400_000).toISOString(),
    });
    // public.api.bsky.app is often 403 for search; api.bsky.app serves the same public AppView.
    let data: BskyPosts | null = null;
    for (const host of ["api.bsky.app", "public.api.bsky.app"]) {
      try {
        await throttle(host, 1_000, ctx.signal);
        data = await getJson<BskyPosts>(`https://${host}/xrpc/app.bsky.feed.searchPosts?${params}`, {
          signal: ctx.signal,
          headers: { "user-agent": BOT_UA, accept: "application/json" },
        });
        break;
      } catch (err) {
        if (ctx.signal?.aborted) throw err;
        log("bluesky_search", `${host} failed`, err);
      }
    }
    if (!data) return [];
    return (data.posts ?? []).map((p) => {
      const rkey = p.uri.split("/").pop();
      const profile = `https://bsky.app/profile/${p.author.handle}`;
      const name = p.author.displayName?.trim();
      return {
        platform: "bluesky" as const,
        url: `${profile}/post/${rkey}`,
        title: `${name || p.author.handle} on Bluesky`,
        // Include the bio: find_email checks it for a publicly written address.
        text: clip(
          [p.record.text ?? "", p.author.description ? `\n\nAuthor bio: ${p.author.description}` : ""].join(""),
          2000
        ),
        author: name ? `${name} (@${p.author.handle})` : `@${p.author.handle}`,
        authorUrl: profile,
        postedAt: p.record.createdAt ?? p.indexedAt,
      };
    });
  });
}

/* ---------- github_search (issues: "alternative to X", feature requests) ---------- */

type GhIssues = {
  items?: {
    html_url: string;
    title: string;
    body?: string | null;
    user?: { login: string; html_url: string };
    created_at: string;
  }[];
};

export function githubSearch(ctx: ToolContext, query: string): Promise<SourceResult[]> {
  return cached(ctx, `github_search:${query.toLowerCase()}`, [], async () => {
    const token = process.env.GITHUB_TOKEN;
    // Unauthenticated search allows 10 requests/minute.
    await throttle("api.github.com", token ? 2_000 : 6_000, ctx.signal);
    const since = new Date(Date.now() - 30 * DAY * 1000).toISOString().slice(0, 10);
    const params = new URLSearchParams({
      q: `${query} is:issue created:>${since}`,
      sort: "created",
      order: "desc",
      per_page: "20",
    });
    const data = await getJson<GhIssues>(`https://api.github.com/search/issues?${params}`, {
      signal: ctx.signal,
      headers: {
        accept: "application/vnd.github+json",
        "user-agent": BOT_UA,
        "x-github-api-version": "2022-11-28",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    });
    return (data.items ?? []).map((i) => ({
      platform: "github" as const,
      url: i.html_url,
      title: i.title,
      text: clip((i.body ?? i.title).trim(), 2000),
      author: i.user?.login,
      authorUrl: i.user?.html_url,
      postedAt: i.created_at,
    }));
  });
}
