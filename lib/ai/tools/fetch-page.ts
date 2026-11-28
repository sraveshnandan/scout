import "server-only";
import * as cheerio from "cheerio";
import { CrawlError, MAX_TEXT_CHARS, assertPublicUrl, fetchHtml } from "@/lib/ai/crawler";
import {
  BROWSER_UA,
  REQUEST_TIMEOUT_MS,
  cached,
  isLoginWalled,
  log,
  platformForUrl,
  throttle,
  type SourceResult,
  type ToolContext,
} from "@/lib/ai/tools/shared";

const MIN_TEXT = 200;

export type PageContent = SourceResult & { html?: string };

/**
 * fetch_page(url): main content (cheerio), capped at 15k chars, plus author/date from meta tags.
 * Uses the crawler's SSRF guard (public hosts only, re-validated redirects, 10s timeout).
 * Empty / JS-only / blocked pages fall back to r.jina.ai. Login-walled hosts are never fetched.
 * Returns [] on failure.
 */
export function fetchPageTool(ctx: ToolContext, url: string, opts: { keepHtml?: boolean } = {}): Promise<PageContent[]> {
  return cached(ctx, `fetch_page:${url}:${opts.keepHtml ? 1 : 0}`, [], async () => {
    if (isLoginWalled(url)) {
      log("fetch_page", `skipping login-walled page ${url}`);
      return [];
    }

    let page: PageContent | null = null;
    try {
      const res = await fetchHtml(url, ctx.signal);
      page = extract(res.html, res.url);
      if (opts.keepHtml) page.html = res.html;
    } catch (err) {
      if (ctx.signal?.aborted) throw err;
      // Private/unresolvable addresses must not be handed to the proxy either.
      if (err instanceof CrawlError && /private address|Not a public|resolve/.test(err.message)) throw err;
      log("fetch_page", `direct fetch failed for ${url}, trying reader fallback`, err);
    }

    if (!page || page.text.length < MIN_TEXT) {
      const viaReader = await jinaReader(url, ctx.signal).catch((err) => {
        if (ctx.signal?.aborted) throw err;
        log("fetch_page", `reader fallback failed for ${url}`, err);
        return null;
      });
      if (viaReader && viaReader.length > (page?.text.length ?? 0)) {
        page = { ...(page ?? { platform: platformForUrl(url), url, title: "" }), text: viaReader.slice(0, MAX_TEXT_CHARS) };
      }
    }
    return page ? [page] : [];
  });
}

function extract(html: string, url: string): PageContent {
  const $ = cheerio.load(html);
  const meta = (...keys: string[]) => {
    for (const k of keys) {
      const v = $(`meta[property="${k}"], meta[name="${k}"], meta[itemprop="${k}"]`).first().attr("content");
      if (v?.trim()) return v.trim();
    }
    return undefined;
  };

  const title = meta("og:title") || $("title").first().text().trim();
  const author = meta("author", "article:author", "twitter:creator", "parsely-author") || $('[rel="author"]').first().text().trim() || undefined;
  const postedAt =
    meta("article:published_time", "og:published_time", "datePublished", "date", "pubdate", "dc.date") ||
    $("time[datetime]").first().attr("datetime") ||
    undefined;

  $("script, style, noscript, svg, template, iframe, nav, footer, header, aside, form, button, [aria-hidden='true']").remove();
  const root = ["article", "main", "[role='main']", "#content", ".content", "body"]
    .map((sel) => $(sel).first())
    .find((el) => el.length && el.text().trim().length > MIN_TEXT) ?? $("body");

  root.find("br").replaceWith("\n");
  root.find("p, div, li, h1, h2, h3, h4, h5, h6, blockquote, tr, section").each((_, el) => {
    $(el).append("\n");
  });
  const text = root
    .text()
    .replace(/[ \t\f\v ]+/g, " ")
    .replace(/ *\n\s*/g, "\n")
    .trim()
    .slice(0, MAX_TEXT_CHARS);

  return {
    platform: platformForUrl(url),
    url,
    title,
    text,
    ...(author ? { author } : {}),
    ...(postedAt && !Number.isNaN(Date.parse(postedAt)) ? { postedAt: new Date(postedAt).toISOString() } : {}),
  };
}

/** r.jina.ai renders JS pages and returns readable text. Max 1 request per 3s. */
async function jinaReader(url: string, signal?: AbortSignal) {
  await assertPublicUrl(url);
  await throttle("r.jina.ai", 3_000, signal);
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const res = await fetch(`https://r.jina.ai/${url}`, {
    cache: "no-store",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: { "user-agent": BROWSER_UA, accept: "text/plain", "x-return-format": "text" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.text()).trim();
}
