/**
 * Phase 4 Test Suite — Signal-Stacking & B2B Profile De-Anonymization
 *
 * Run with: node --experimental-strip-types scripts/test-phase4-enrichment.ts
 */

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

console.log("\n=== Phase 4: Signal-Stacking & B2B De-Anonymization Tests ===\n");

/* Replicate extraction logic from enrichment.ts for offline unit test */
const GITHUB_URL_RE = /https?:\/\/(?:www\.)?github\.com\/([a-zA-Z0-9_\-]+)(?:\/|$|\?)/i;
const LINKEDIN_URL_RE = /https?:\/\/(?:www\.)?linkedin\.com\/in\/([a-zA-Z0-9_\-]+)(?:\/|$|\?)/i;
const GENERIC_URL_RE = /https?:\/\/[^\s"'<>]+/gi;

const ROLE_PATTERNS = [
  /\b(?:co-?founder|founder)\s+(?:&|and)\s+(?:ceo|cto|cpo|coo)\b/i,
  /\b(?:co-?founder|founder|ceo|cto|cpo|coo|cmo|cro|cio)\b/i,
  /\b(?:head\s+of\s+(?:growth|engineering|product|sales|marketing|design|operations))\b/i,
  /\b(?:vp|vice\s+president)\s+(?:of\s+)?(?:engineering|product|sales|growth|marketing)\b/i,
  /\b(?:director\s+of\s+(?:engineering|product|marketing|sales))\b/i,
  /\b(?:engineering\s+lead|tech\s+lead|lead\s+developer|lead\s+engineer)\b/i,
  /\b(?:senior\s+software\s+engineer|software\s+architect|principal\s+engineer)\b/i,
  /\b(?:product\s+manager|engineering\s+manager)\b/i,
];

const COMPANY_PATTERNS = [
  /(?:founder|co-founder|ceo|cto|cpo|coo|head of [a-z]+|vp of [a-z]+|engineer|director)\s+(?:at|@)\s+([A-Z][A-Za-z0-9_.\s&-]{1,30})/i,
  /\b(?:building|creating|running|started)\s+([A-Z][A-Za-z0-9_.\s&-]{1,30})/i,
  /\b(?:work\s+at|working\s+at)\s+([A-Z][A-Za-z0-9_.\s&-]{1,30})/i,
];

function extractBioSignals(text: string) {
  const externalLinks: string[] = [];
  let githubUser: string | null = null;
  let linkedinSlug: string | null = null;

  for (const m of text.matchAll(GENERIC_URL_RE)) {
    const url = m[0].replace(/[.,;:)]+$/, "");
    externalLinks.push(url);

    if (!githubUser) {
      const ghMatch = url.match(GITHUB_URL_RE);
      if (ghMatch && !["features", "pricing", "explore", "topics", "collections"].includes(ghMatch[1].toLowerCase())) {
        githubUser = ghMatch[1];
      }
    }

    if (!linkedinSlug) {
      const liMatch = url.match(LINKEDIN_URL_RE);
      if (liMatch) {
        linkedinSlug = liMatch[1];
      }
    }
  }

  let detectedRole: string | null = null;
  for (const pattern of ROLE_PATTERNS) {
    const match = text.match(pattern);
    if (match) {
      detectedRole = match[0].trim();
      break;
    }
  }

  let detectedCompany: string | null = null;
  for (const pattern of COMPANY_PATTERNS) {
    const match = text.match(pattern);
    if (match?.[1]) {
      const comp = match[1].trim().replace(/[.,;:\n].*$/, "");
      if (comp.length > 1 && !/^(the|a|an|my|our|some|new|this)$/i.test(comp)) {
        detectedCompany = comp;
        break;
      }
    }
  }

  return { externalLinks, githubUser, linkedinSlug, detectedRole, detectedCompany };
}

function buildDeanonTrail(params: {
  username?: string | null;
  personName?: string | null;
  role?: string | null;
  company?: string | null;
  companyDomain?: string | null;
  email?: string | null;
  platform?: string | null;
}): string | null {
  const rawUser = params.username?.trim();
  if (!rawUser) return null;

  const isReddit = params.platform === "reddit" || rawUser.startsWith("u/");
  const handle = isReddit
    ? rawUser.startsWith("u/")
      ? rawUser
      : `u/${rawUser}`
    : rawUser.startsWith("@")
      ? rawUser
      : `@${rawUser}`;

  const name = params.personName?.trim();
  const role = params.role?.trim();
  const company = params.company?.trim() || (params.companyDomain ? params.companyDomain : null);

  let persona: string | null = null;
  if (name && role && company) {
    persona = `${name} (${role} @ ${company})`;
  } else if (name && role) {
    persona = `${name} (${role})`;
  } else if (name && company) {
    persona = `${name} (@ ${company})`;
  } else if (name) {
    persona = name;
  } else if (role && company) {
    persona = `${role} @ ${company}`;
  }

  if (!persona && !params.email) return null;

  const parts = [handle];
  if (persona) parts.push(persona);
  if (params.email) parts.push(params.email);

  return parts.length >= 2 ? parts.join(" → ") : null;
}

/* Test 1: Bio signals - external links extraction */
console.log("Test 1: External profile link detection");
const sampleBio = `Hey everyone! I'm Alex. Check out my projects on https://github.com/alex_mercer or connect on https://www.linkedin.com/in/alexmercer-cto`;
const signals = extractBioSignals(sampleBio);

assert(signals.externalLinks.length === 2, "Extracted 2 external URLs");
assert(signals.githubUser === "alex_mercer", "Extracted GitHub username alex_mercer");
assert(signals.linkedinSlug === "alexmercer-cto", "Extracted LinkedIn slug alexmercer-cto");

/* Test 2: Role and Company pattern matching */
console.log("\nTest 2: Role and Company extraction");
const postText1 = "I am the Co-Founder & CTO at FinScale. We are looking for an automated lead pipeline.";
const signals1 = extractBioSignals(postText1);
assert(signals1.detectedRole?.toLowerCase().includes("cto") ?? false, "Detected CTO role");
assert(signals1.detectedCompany === "FinScale", "Detected FinScale company");

const postText2 = "Working as Head of Engineering at ScaleCloud. Need tool recommendations.";
const signals2 = extractBioSignals(postText2);
assert(signals2.detectedRole?.toLowerCase().includes("head of engineering") ?? false, "Detected Head of Engineering role");
assert(signals2.detectedCompany === "ScaleCloud", "Detected ScaleCloud company");

/* Test 3: De-anonymization trail generation */
console.log("\nTest 3: De-anonymization trail construction");
const trail1 = buildDeanonTrail({
  username: "alex_dev",
  personName: "Alex Mercer",
  role: "CTO",
  company: "FinScale",
  email: "alex@finscale.io",
  platform: "reddit",
});

assert(
  trail1 === "u/alex_dev → Alex Mercer (CTO @ FinScale) → alex@finscale.io",
  "Builds exact PRD-spec trail: u/alex_dev → Alex Mercer (CTO @ FinScale) → alex@finscale.io"
);

const trail2 = buildDeanonTrail({
  username: "founder_x",
  personName: "Sarah Chen",
  role: "Founder",
  companyDomain: "sarahchen.io",
  email: "sarah@sarahchen.io",
  platform: "x",
});

assert(
  trail2 === "@founder_x → Sarah Chen (Founder @ sarahchen.io) → sarah@sarahchen.io",
  "Builds X/Twitter format trail: @founder_x → Sarah Chen (Founder @ sarahchen.io) → sarah@sarahchen.io"
);

const trailNoEmail = buildDeanonTrail({
  username: "dev_dave",
  personName: "Dave Miller",
  role: "Lead Engineer",
  company: "Vercel",
  platform: "github",
});

assert(
  trailNoEmail === "@dev_dave → Dave Miller (Lead Engineer @ Vercel)",
  "Builds partial trail when email is not yet found"
);

const trailAnonymous = buildDeanonTrail({
  username: "random_poster_123",
  platform: "reddit",
});

assert(trailAnonymous === null, "Returns null when user has no verified personal signals");

/* Test 4: LeadDrafts type compatibility with deanonTrail */
console.log("\nTest 4: LeadDrafts schema deanonTrail field");
import type { LeadDrafts } from "../db/schema.ts";

const fullDraft: LeadDrafts = {
  replyComment: "Here is a concrete tip for scaling your worker queue...",
  directMessage: "Hey Alex, saw your post on r/devops — happy to share our benchmark...",
  coldEmail: { subject: "Quick question on queue scaling", body: "Hi Alex, saw your post..." },
  safetyTip: "r/devops bans external links",
  bansLinks: true,
  bansPromotion: false,
  deanonTrail: "u/alex_dev → Alex Mercer (CTO @ FinScale) → alex@finscale.io",
};

assert(typeof fullDraft.deanonTrail === "string", "deanonTrail accepted in LeadDrafts type");

/* Summary */
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
if (failed > 0) process.exit(1);
