import "server-only";

/**
 * Subreddit Safety Inspector — Phase 2: Anti-Shadowban Guard
 *
 * Fetches subreddit rules and returns a parsed safety profile:
 * - bansLinks: true if the community forbids external links
 * - bansPromotion: true if self-promotion / commercial posts are forbidden
 * - requiresKarma: true if minimum karma is mentioned
 * - rules: raw rule titles for display
 * - safetyTip: human-readable warning to show alongside the draft
 */

export interface SubredditRules {
  subreddit: string;
  bansLinks: boolean;
  bansPromotion: boolean;
  requiresKarma: boolean;
  rules: string[];
  safetyTip: string | null;
}

/** Keywords that indicate a community bans external links */
const LINK_BAN_PATTERNS = [
  /no\s+(external\s+)?links?/i,
  /links?\s+(are\s+)?not\s+allowed/i,
  /don'?t\s+post\s+links?/i,
  /no\s+url/i,
];

/** Keywords that indicate a community bans self-promotion / commercial content */
const PROMO_BAN_PATTERNS = [
  /no\s+self.?promot/i,
  /no\s+advert/i,
  /no\s+spam/i,
  /no\s+market/i,
  /no\s+commercial/i,
  /no\s+promotional/i,
  /no\s+affiliate/i,
  /no\s+referral/i,
];

/** Keywords that indicate minimum karma is required */
const KARMA_PATTERNS = [/karma/i, /minimum\s+account\s+age/i, /account\s+must\s+be/i];

function matchesAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((p) => p.test(text));
}

type RedditRulesResponse = {
  rules?: Array<{ short_name?: string; description?: string; kind?: string }>;
};

/**
 * Fetches subreddit rules via the public Reddit rules endpoint.
 * Returns null on any network / parse failure — callers degrade gracefully.
 */
export async function fetchSubredditRules(
  subreddit: string,
  signal?: AbortSignal
): Promise<SubredditRules | null> {
  const sub = subreddit.replace(/^r\//i, "").replace(/[^A-Za-z0-9_]/g, "");
  if (!sub) return null;

  try {
    const url = `https://www.reddit.com/r/${encodeURIComponent(sub)}/about/rules.json`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Scout Lead Agent/1.0 (community rule check; read-only)" },
      signal,
    });

    if (!res.ok) return null;

    const data = (await res.json()) as RedditRulesResponse;
    const rules = (data.rules ?? [])
      .map((r) => [r.short_name ?? "", r.description ?? ""].join(" ").trim())
      .filter(Boolean);

    const allText = rules.join(" ");

    const bansLinks = matchesAny(allText, LINK_BAN_PATTERNS);
    const bansPromotion = matchesAny(allText, PROMO_BAN_PATTERNS);
    const requiresKarma = matchesAny(allText, KARMA_PATTERNS);

    const tips: string[] = [];
    if (bansLinks)
      tips.push(`r/${sub} bans external links — use the text-only reply or reach out via DM`);
    if (bansPromotion)
      tips.push(`r/${sub} bans self-promotion — keep the reply purely helpful with no product mentions`);
    if (requiresKarma) tips.push(`r/${sub} may require minimum karma to post`);

    return {
      subreddit: sub,
      bansLinks,
      bansPromotion,
      requiresKarma,
      rules,
      safetyTip: tips.length > 0 ? tips.join(". ") + "." : null,
    };
  } catch {
    return null;
  }
}

/**
 * Extracts subreddit name from a Reddit post URL.
 * e.g. "https://www.reddit.com/r/saas/comments/abc123/..." → "saas"
 */
export function extractSubredditFromUrl(postUrl: string): string | null {
  try {
    const m = postUrl.match(/reddit\.com\/r\/([A-Za-z0-9_]+)/i);
    return m?.[1] ?? null;
  } catch {
    return null;
  }
}
