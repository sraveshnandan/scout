import "server-only";
import type { LeadPlatform } from "@/db/schema";

/** Common shape every search/fetch tool returns. */
export type SourceResult = {
  platform: LeadPlatform;
  url: string;
  title: string;
  text: string;
  author?: string;
  authorUrl?: string;
  postedAt?: string;
};

/** Per-run state shared by all tools: cache, budgets and the run's abort signal. */
export type ToolContext = {
  signal?: AbortSignal;
  /** The same tool call (name + args) is never requested twice in a run. */
  cache: Map<string, Promise<unknown>>;
  webSearches: number;
  maxWebSearches: number;
};

export function createToolContext(signal?: AbortSignal, maxWebSearches = 12): ToolContext {
  return { signal, cache: new Map(), webSearches: 0, maxWebSearches };
}

export const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
export const BOT_UA = "ScoutLeadAgent/0.1";
export const REQUEST_TIMEOUT_MS = 10_000;

export function log(tool: string, message: string, err?: unknown) {
  console.warn(`[lead-tools:${tool}] ${message}${err ? `: ${(err as Error)?.message ?? err}` : ""}`);
}

/* ---------- Per-host rate limiter (process-wide, so parallel runs stay polite too) ---------- */

const nextSlot = new Map<string, number>();

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        reject(signal.reason);
      },
      { once: true }
    );
  });
}

/** Waits until `host` may be called again; requests to one host are spaced at least `minIntervalMs` apart. */
export async function throttle(host: string, minIntervalMs: number, signal?: AbortSignal) {
  const now = Date.now();
  const at = Math.max(now, nextSlot.get(host) ?? 0);
  nextSlot.set(host, at + minIntervalMs);
  if (at > now) await sleep(at - now, signal);
}

/** Cached, fail-soft wrapper: errors are logged and turn into `fallback`. */
export function cached<T>(ctx: ToolContext, key: string, fallback: T, fn: () => Promise<T>): Promise<T> {
  const hit = ctx.cache.get(key);
  if (hit) return hit as Promise<T>;
  const tool = key.split(":")[0];
  const p = fn().catch((err) => {
    if (ctx.signal?.aborted) throw err;
    log(tool, `failed (${key.slice(0, 120)})`, err);
    return fallback;
  });
  ctx.cache.set(key, p);
  return p;
}

/** fetch with a timeout tied to the run's signal. Throws on non-2xx. */
export async function getJson<T>(url: string, init: RequestInit & { signal?: AbortSignal } = {}): Promise<T> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const res = await fetch(url, {
    ...init,
    cache: "no-store",
    signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
  return (await res.json()) as T;
}

/* ---------- Text helpers ---------- */

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#x27": "'", "#39": "'", "#x2F": "/" };

export function stripHtml(html: string) {
  return html
    .replace(/<p>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (ENTITIES[e]) return ENTITIES[e];
      if (e[0] === "#") {
        const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
      }
      return m;
    })
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

export function clip(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Hosts we never fetch: login-walled, so only the search snippet is used. */
const LOGIN_WALLED = /(^|\.)(linkedin\.com|instagram\.com|facebook\.com|x\.com|twitter\.com|threads\.net)$/i;

export function isLoginWalled(url: string) {
  try {
    return LOGIN_WALLED.test(new URL(url).hostname);
  } catch {
    return true;
  }
}

export function platformForUrl(url: string): LeadPlatform {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (/^(x|twitter)\.com$/.test(host)) return "x";
    if (/(^|\.)linkedin\.com$/.test(host)) return "linkedin";
    if (/(^|\.)reddit\.com$/.test(host)) return "reddit";
    if (host === "news.ycombinator.com") return "hackernews";
    if (host === "bsky.app") return "bluesky";
    if (host === "github.com") return "github";
  } catch {}
  return "web";
}

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

/** Simple concurrency limiter. */
export function limiter(max: number) {
  let active = 0;
  const queue: (() => void)[] = [];
  return async function run<T>(fn: () => Promise<T>): Promise<T> {
    if (active >= max) await new Promise<void>((r) => queue.push(r));
    active++;
    try {
      return await fn();
    } finally {
      active--;
      queue.shift()?.();
    }
  };
}
