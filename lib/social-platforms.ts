// Shared by server and client code — no secrets here.
import type { SocialPlatform } from "@/db/schema";

export const SOCIAL_PLATFORMS = ["x", "linkedin", "instagram", "reddit", "facebook"] as const satisfies readonly SocialPlatform[];

export type SocialPlatformConfig = {
  label: string;
  /** Hostnames that belong to this platform (used for dedupe, guards and "expired" marking). */
  hosts: string[];
  loginUrl: string;
  /** A page that only shows the feed when signed in (used to verify the login). */
  homeUrl: string;
  /** Direct search URL for a query — the agent goes here instead of clicking through menus. */
  searchUrl: (q: string) => string;
};

const enc = encodeURIComponent;
/** First day of the 30-day lead window, YYYY-MM-DD. */
const monthAgo = () => new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);

export const SOCIAL_CONFIG: Record<SocialPlatform, SocialPlatformConfig> = {
  x: {
    label: "X",
    hosts: ["x.com", "twitter.com"],
    loginUrl: "https://x.com/i/flow/login",
    homeUrl: "https://x.com/home",
    // Latest tab, last 30 days, no retweets/link-spam. `q` may use X operators (OR, quotes).
    searchUrl: (q) => `https://x.com/search?q=${enc(`${q} -filter:links -filter:retweets since:${monthAgo()}`)}&f=live`,
  },
  linkedin: {
    label: "LinkedIn",
    hosts: ["linkedin.com"],
    loginUrl: "https://www.linkedin.com/login",
    homeUrl: "https://www.linkedin.com/feed/",
    searchUrl: (q) =>
      `https://www.linkedin.com/search/results/content/?keywords=${enc(q)}&datePosted=%22past-month%22&sortBy=%22date_posted%22`,
  },
  instagram: {
    label: "Instagram",
    hosts: ["instagram.com"],
    loginUrl: "https://www.instagram.com/accounts/login/",
    homeUrl: "https://www.instagram.com/",
    searchUrl: (q) => `https://www.instagram.com/explore/search/keyword/?q=${enc(q)}`,
  },
  reddit: {
    label: "Reddit",
    hosts: ["reddit.com"],
    loginUrl: "https://www.reddit.com/login/",
    homeUrl: "https://www.reddit.com/",
    // old.reddit: same sign-in, real relevance + month filter, and stable markup (author, permalink,
    // timestamp on every result and comment). New Reddit's "sort=new" search mostly ignores the query.
    searchUrl: (q) => `https://old.reddit.com/search?q=${enc(q)}&sort=relevance&t=month`,
  },
  facebook: {
    label: "Facebook",
    hosts: ["facebook.com"],
    loginUrl: "https://www.facebook.com/login/",
    homeUrl: "https://www.facebook.com/",
    searchUrl: (q) => `https://www.facebook.com/search/posts/?q=${enc(q)}`,
  },
};

/** Platforms whose search URL above filters to the last month (Instagram/Facebook can't via URL). */
export const DATE_FILTERED_SEARCH = new Set<string>(["x", "linkedin", "reddit", "google"]);

export function isSocialPlatform(v: unknown): v is SocialPlatform {
  return typeof v === "string" && (SOCIAL_PLATFORMS as readonly string[]).includes(v);
}

/** The social platform a URL belongs to, if any. */
export function platformOfUrl(url: string): SocialPlatform | null {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  for (const p of SOCIAL_PLATFORMS) {
    if (SOCIAL_CONFIG[p].hosts.some((h) => host === h || host.endsWith(`.${h}`))) return p;
  }
  return null;
}

export const READ_ONLY_NOTICE =
  "RadarOps only reads public posts and profiles. It never posts, DMs, follows or likes from your account.";
