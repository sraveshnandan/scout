import "server-only";
import type { ChatCompletionFunctionTool } from "openai/resources/chat/completions";
import { blueskySearch, githubSearch, hnSearch, redditSearch } from "@/lib/ai/tools/community";
import { fetchPageTool } from "@/lib/ai/tools/fetch-page";
import { webSearch } from "@/lib/ai/tools/web-search";
import type { SourceResult, ToolContext } from "@/lib/ai/tools/shared";

export { createToolContext, type SourceResult, type ToolContext } from "@/lib/ai/tools/shared";
export { findEmail, cleanDomain, type EmailHit } from "@/lib/ai/tools/find-email";
export { fetchPageTool, webSearch, redditSearch, hnSearch, blueskySearch, githubSearch };

const str = (description: string) => ({ type: "string", description });

/** Search tools the lead agent can call. All of them are free, public and need no social login. */
export const SEARCH_TOOLS: ChatCompletionFunctionTool[] = [
  {
    type: "function",
    function: {
      name: "reddit_search",
      description: "Search public Reddit posts. Best source for people asking for tool recommendations or complaining about a problem.",
      parameters: {
        type: "object",
        properties: {
          query: str("Search query, phrased like a real post, 2-8 words"),
          timeframe: { type: "string", enum: ["week", "month"], description: "Default month (leads must be from the last 30 days)" },
          subreddit: str("Optional subreddit name without r/, e.g. SaaS"),
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "hn_search",
      description: "Search Hacker News stories and comments from the last 30 days.",
      parameters: { type: "object", properties: { query: str("Search query, 1-5 words") }, required: ["query"] },
    },
  },
  {
    type: "function",
    function: {
      name: "bluesky_search",
      description: "Search recent public Bluesky posts.",
      parameters: { type: "object", properties: { query: str("Search query, 1-6 words") }, required: ["query"] },
    },
  },
  {
    type: "function",
    function: {
      name: "github_search",
      description: 'Search recent GitHub issues, e.g. "alternative to <competitor>" or feature requests. Only for developer tools.',
      parameters: { type: "object", properties: { query: str("Search query") }, required: ["query"] },
    },
  },
  {
    type: "function",
    function: {
      name: "web_search",
      description:
        "General web search (limited budget, ~12 per run). Use `site` for x.com, linkedin.com/posts, quora.com, indiehackers.com, producthunt.com, g2.com, capterra.com.",
      parameters: {
        type: "object",
        properties: { query: str("Search query"), site: str("Optional domain/path filter, e.g. indiehackers.com") },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "fetch_page",
      description: "Read one public page (forum thread, blog post) when the snippet is too short to judge intent. Never for linkedin/instagram/x.",
      parameters: { type: "object", properties: { url: str("Absolute URL") }, required: ["url"] },
    },
  },
  {
    type: "function",
    function: {
      name: "finish_search",
      description: "Call when you have gathered enough candidate posts (or searched all planned queries).",
      parameters: { type: "object", properties: {} },
    },
  },
];

export type ToolArgs = { query?: string; site?: string; subreddit?: string; timeframe?: string; url?: string };

/** Runs a search tool by name. Never throws (except on abort) — unknown tools / failures return []. */
export async function runSearchTool(ctx: ToolContext, name: string, args: ToolArgs): Promise<SourceResult[]> {
  const query = String(args.query ?? "").trim().slice(0, 200);
  switch (name) {
    case "reddit_search":
      return query ? redditSearch(ctx, query, args.timeframe === "week" ? "week" : "month", args.subreddit) : [];
    case "hn_search":
      return query ? hnSearch(ctx, query) : [];
    case "bluesky_search":
      return query ? blueskySearch(ctx, query) : [];
    case "github_search":
      return query ? githubSearch(ctx, query) : [];
    case "web_search":
      return query ? webSearch(ctx, query, args.site) : [];
    case "fetch_page":
      return args.url ? fetchPageTool(ctx, String(args.url)) : [];
    default:
      return [];
  }
}
