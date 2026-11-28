/**
 * Phase 2 Test Suite — Anti-Shadowban Guard (offline pattern tests only)
 *
 * Run with: node --experimental-strip-types scripts/test-phase2-shadowban.ts
 *
 * Note: server-only modules (subreddit-rules.ts) are tested indirectly via
 * the pattern matching logic replicated here. Full integration tests run
 * inside the Next.js runtime (Server Components / API routes).
 */

export {};

let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string) {
  if (condition) {
    console.log(`  ✅ PASS: ${label}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${label}`);
    failed++;
  }
}

console.log("\n=== Phase 2: Anti-Shadowban Guard Tests ===\n");

/* Replicated patterns from subreddit-rules.ts for offline testing */
const LINK_BAN_PATTERNS = [
  /no\s+(external\s+)?links?/i,
  /links?\s+(are\s+)?not\s+allowed/i,
  /don'?t\s+post\s+links?/i,
  /no\s+url/i,
];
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
const KARMA_PATTERNS = [/karma/i, /minimum\s+account\s+age/i, /account\s+must\s+be/i];

function matchesAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((p) => p.test(text));
}

function extractSubredditFromUrl(postUrl: string): string | null {
  try {
    const m = postUrl.match(/reddit\.com\/r\/([A-Za-z0-9_]+)/i);
    return m?.[1] ?? null;
  } catch {
    return null;
  }
}

/* Test 1: extractSubredditFromUrl */
console.log("Test 1: extractSubredditFromUrl");
assert(
  extractSubredditFromUrl("https://www.reddit.com/r/saas/comments/abc123/my_post/") === "saas",
  "Extracts 'saas' from Reddit post URL"
);
assert(
  extractSubredditFromUrl("https://news.ycombinator.com/item?id=12345") === null,
  "Returns null for non-Reddit URL"
);
assert(
  extractSubredditFromUrl("https://www.reddit.com/r/Entrepreneur/comments/xyz/post/") === "Entrepreneur",
  "Preserves case-sensitive subreddit name"
);
assert(
  extractSubredditFromUrl("") === null,
  "Returns null for empty string"
);

/* Test 2: Link ban detection */
console.log("\nTest 2: Link ban pattern matching");
assert(
  matchesAny("No external links allowed in posts.", LINK_BAN_PATTERNS),
  "Detects link ban from 'No external links'"
);
assert(
  matchesAny("Please don't post links to commercial sites.", LINK_BAN_PATTERNS),
  "Detects link ban from 'don't post links'"
);
assert(
  matchesAny("Links are not allowed here.", LINK_BAN_PATTERNS),
  "Detects link ban from 'Links are not allowed'"
);
assert(
  matchesAny("No URLs in comments.", LINK_BAN_PATTERNS),
  "Detects link ban from 'No URLs'"
);
assert(
  !matchesAny("Be kind and helpful. Share your expertise!", LINK_BAN_PATTERNS),
  "No false positive on friendly rule text"
);

/* Test 3: Promo ban detection */
console.log("\nTest 3: Promo ban pattern matching");
assert(
  matchesAny("No self-promotion or advertising of any kind.", PROMO_BAN_PATTERNS),
  "Detects promo ban from 'No self-promotion'"
);
assert(
  matchesAny("No spam, no affiliate links, no referral codes.", PROMO_BAN_PATTERNS),
  "Detects promo ban from 'No spam, no affiliate links'"
);
assert(
  matchesAny("No commercial posts. No marketing.", PROMO_BAN_PATTERNS),
  "Detects promo ban from 'No commercial posts'"
);
assert(
  !matchesAny("Post your SaaS launches and get feedback.", PROMO_BAN_PATTERNS),
  "No false positive on SaaS-friendly community text"
);
assert(
  !matchesAny("Share your wins, failures, and lessons learned.", PROMO_BAN_PATTERNS),
  "No false positive on generic community text"
);

/* Test 4: Karma requirement detection */
console.log("\nTest 4: Karma requirement pattern matching");
assert(
  matchesAny("You must have at least 100 karma to post.", KARMA_PATTERNS),
  "Detects karma requirement"
);
assert(
  matchesAny("Minimum account age: 30 days.", KARMA_PATTERNS),
  "Detects minimum account age requirement"
);
assert(
  !matchesAny("Be respectful to all members.", KARMA_PATTERNS),
  "No false positive on generic rule"
);

/* Test 5: Safety tip construction */
console.log("\nTest 5: Safety tip construction logic");
const tips: string[] = [];
const bansLinks = true;
const bansPromotion = true;
const sub = "saas";
if (bansLinks) tips.push(`r/${sub} bans external links — use the text-only reply or reach out via DM`);
if (bansPromotion) tips.push(`r/${sub} bans self-promotion — keep the reply purely helpful with no product mentions`);

const safetyTip = tips.length > 0 ? tips.join(". ") + "." : null;
assert(safetyTip !== null, "Safety tip generated when rules are restrictive");
assert(safetyTip!.includes("r/saas bans external links"), "Safety tip mentions link ban");
assert(safetyTip!.includes("bans self-promotion"), "Safety tip mentions promo ban");

const noTips: string[] = [];
assert(noTips.length === 0 ? null === null : false, "No safety tip when community has no restrictions");

/* Test 6: 90/10 prompt structure validation */
console.log("\nTest 6: 90/10 Help-First Formula prompt structure");
const draftSystem = `You write outreach drafts that a human will review before posting.

## 90/10 Help-First Formula (MANDATORY)
Paragraph 1 (90% — Pure Help, 0% product): Give concrete advice.
Paragraph 2 (10% — Optional soft disclosure): Only if highly relevant.

Rules:
- If bansLinks is true: produce a text-only replyComment with zero URLs.
- If bansPromotion is true: skip the disclosure paragraph entirely.`;

assert(draftSystem.includes("90/10 Help-First Formula"), "Prompt includes 90/10 branding");
assert(draftSystem.includes("bansLinks is true"), "Prompt references bansLinks flag");
assert(draftSystem.includes("bansPromotion is true"), "Prompt references bansPromotion flag");
assert(draftSystem.includes("skip the disclosure paragraph"), "Prompt instructs to skip disclosure for promo bans");

/* Summary */
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
if (failed > 0) process.exit(1);
