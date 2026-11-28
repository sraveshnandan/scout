import "server-only";
import * as cheerio from "cheerio";
import {
  BROWSER_UA,
  REQUEST_TIMEOUT_MS,
  cached,
  clip,
  getJson,
  log,
  platformForUrl,
  throttle,
  type SourceResult,
  type ToolContext,
} from "@/lib/ai/tools/shared";

/**
 * web_search(query, site?) — free provider chain:
 *   Tavily (if TAVILY_API_KEY) → DuckDuckGo HTML → SearXNG (if SEARXNG_URL).
 * The next provider is tried only when the previous one fails or returns nothing.
 */
export function webSearch(ctx: ToolContext, query: string, site?: string | null): Promise<SourceResult[]> {
  const cleanSite = site?.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "") || null;
  const q = cleanSite ? `${query} site:${cleanSite}` : query;

  return cached(ctx, `web_search:${q.toLowerCase()}`, [], async () => {
    if (ctx.webSearches >= ctx.maxWebSearches) {
      log("web_search", `budget of ${ctx.maxWebSearches} searches reached, skipping "${q}"`);
      return [];
    }
    ctx.webSearches++;

    const providers: [string, () => Promise<SourceResult[]>][] = [];
    if (process.env.TAVILY_API_KEY) providers.push(["tavily", () => tavily(q, ctx.signal)]);
    providers.push(["duckduckgo", () => duckduckgo(q, ctx.signal)]);
    if (process.env.SEARXNG_URL) providers.push(["searxng", () => searxng(q, ctx.signal)]);

    for (const [name, run] of providers) {
      try {
        const results = await run();
        if (results.length) return results;
      } catch (err) {
        if (ctx.signal?.aborted) throw err;
        log("web_search", `${name} failed`, err);
      }
    }
    return [];
  });
}

function toResult(url: string, title: string, text: string, postedAt?: string | null): SourceResult {
  return {
    platform: platformForUrl(url),
    url,
    title: clip(title.trim(), 300),
    text: clip(text.trim(), 1500),
    ...(postedAt ? { postedAt } : {}),
  };
}

async function tavily(query: string, signal?: AbortSignal): Promise<SourceResult[]> {
  const data = await getJson<{ results?: { url: string; title: string; content: string; published_date?: string }[] }>(
    "https://api.tavily.com/search",
    {
      method: "POST",
      signal,
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.TAVILY_API_KEY}` },
      body: JSON.stringify({ query, max_results: 10, search_depth: "basic", time_range: "month" }),
    }
  );
  return (data.results ?? []).map((r) => toResult(r.url, r.title, r.content, r.published_date));
}

async function duckduckgo(query: string, signal?: AbortSignal): Promise<SourceResult[]> {
  await throttle("html.duckduckgo.com", 2_000, signal);
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  // df=m: results from the past month.
  const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}&df=m`, {
    cache: "no-store",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: {
      "user-agent": BROWSER_UA,
      accept: "text/html,application/xhtml+xml",
      "accept-language": "en-US,en;q=0.9",
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const $ = cheerio.load(await res.text());

  const results: SourceResult[] = [];
  $(".result").each((_, el) => {
    const item = $(el);
    if (item.hasClass("result--ad")) return;
    const link = item.find("a.result__a").first();
    const href = link.attr("href");
    if (!href) return;
    let url: string;
    try {
      // Result links are DDG redirects: //duckduckgo.com/l/?uddg=<encoded target>
      const u = new URL(href, "https://duckduckgo.com");
      url = u.searchParams.get("uddg") ?? u.toString();
      if (!/^https?:\/\//.test(url) || new URL(url).hostname.endsWith("duckduckgo.com")) return;
    } catch {
      return;
    }
    results.push(toResult(url, link.text(), item.find(".result__snippet").text()));
  });
  // An empty page with an anomaly form means DDG served a bot check.
  if (!results.length && /anomaly|captcha/i.test($("body").text())) throw new Error("DuckDuckGo bot check");
  return results.slice(0, 15);
}

async function searxng(query: string, signal?: AbortSignal): Promise<SourceResult[]> {
  const base = process.env.SEARXNG_URL!.replace(/\/+$/, "");
  const data = await getJson<{ results?: { url: string; title: string; content?: string; publishedDate?: string }[] }>(
    `${base}/search?q=${encodeURIComponent(query)}&format=json&time_range=month`,
    { signal, headers: { "user-agent": BROWSER_UA, accept: "application/json" } }
  );
  return (data.results ?? []).slice(0, 15).map((r) => toResult(r.url, r.title, r.content ?? "", r.publishedDate));
}
