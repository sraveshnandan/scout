// TEMPORARY: random sample leads shown when a business has no real leads yet.
// They're tailored to the business profile (ICP roles, pain points, keywords, competitors…).
// Turn off with MOCK_LEADS=false in .env, or delete this file and its call sites in lib/leads.ts.
import type { Business, Lead, LeadPlatform } from "@/db/schema";

export const mockLeadsEnabled = process.env.MOCK_LEADS !== "false";

export type MockBusiness = Pick<
  Business,
  "id" | "name" | "industry" | "features" | "targetAudience" | "idealCustomerProfile" | "keywords" | "competitors"
>;

const firstNames = ["Priya", "Marcus", "Sofia", "Daniel", "Aisha", "Tom", "Lena", "Ravi", "Chloe", "Diego", "Hannah", "Kenji", "Nora", "Omar", "Grace", "Felix"];
const lastNames = ["Shah", "Lee", "Alvarez", "Kim", "Khan", "Becker", "Novak", "Patel", "Martin", "Rossi", "Weber", "Tanaka", "Silva", "Haddad", "Chen", "Brooks"];
const companyPrefixes = ["Loop", "North", "Pixel", "Stack", "Bright", "Ship", "Cloud", "Quill", "Tidal", "Orbit", "Fern", "Mint"];
const companySuffixes = ["wise", "beam", "craft", "ly", "desk", "fast", "nest", "labs", "works", "hq"];
const platforms: LeadPlatform[] = ["reddit", "hackernews", "bluesky", "github", "x", "linkedin", "web"];
const locations = ["San Francisco, US", "London, UK", "Berlin, DE", "Bangalore, IN", "Toronto, CA", "Austin, US", null];

const fallback = {
  roles: ["Founder", "Co-founder", "CEO", "Head of Growth", "Marketing Lead", "Product Manager"],
  painPoints: ["wasting hours on manual work", "tools that don't scale", "high costs for little value"],
  keywords: ["a better workflow", "automation", "growth"],
  competitors: ["the usual big players"],
};

// Seeded PRNG so the same business always gets the same sample leads (stable across refreshes/pages).
let rand = Math.random;
function seed(text: string) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  rand = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)];
const int = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
const nonEmpty = (list: string[] | null | undefined, alt: string[]) => (list?.filter(Boolean).length ? list.filter(Boolean) : alt);
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

const postUrlFor = (platform: LeadPlatform, user: string, i: number) =>
  ({
    instagram: `https://www.instagram.com/p/mock${i}`,
    facebook: `https://www.facebook.com/${user}/posts/mock${i}`,
    reddit: `https://www.reddit.com/r/SaaS/comments/mock${i}`,
    hackernews: `https://news.ycombinator.com/item?id=${40000000 + i}`,
    bluesky: `https://bsky.app/profile/${user}.bsky.social/post/mock${i}`,
    github: `https://github.com/${user}/issues/${i}`,
    x: `https://x.com/${user}/status/mock${i}`,
    linkedin: `https://www.linkedin.com/posts/${user}-mock${i}`,
    web: `https://example.com/blog/mock-${i}`,
  })[platform];

export function generateMockLeads(business: MockBusiness, leadCap: number): Lead[] {
  seed(business.id);
  const count = Math.min(leadCap, int(4, 6));
  const icp = business.idealCustomerProfile;
  const roles = nonEmpty(icp?.roles, nonEmpty(business.targetAudience, fallback.roles));
  const painPoints = nonEmpty(icp?.painPoints, fallback.painPoints);
  const keywords = nonEmpty(business.keywords, fallback.keywords);
  const competitors = nonEmpty(business.competitors, fallback.competitors);
  const industries = nonEmpty(icp?.industries, business.industry ? [business.industry] : ["tech"]);
  const feature = (business.features ?? []).find(Boolean);
  // Sample leads look freshly generated ("just now").
  const now = Date.now();

  return Array.from({ length: count }, (_, i) => {
    const first = pick(firstNames);
    const last = pick(lastNames);
    const company = pick(companyPrefixes) + pick(companySuffixes);
    const domain = `${company.toLowerCase()}.com`;
    const username = `${first}${last}`.toLowerCase();
    const platform = pick(platforms);
    const keyword = pick(keywords);
    const pain = lower(pick(painPoints));
    const competitor = pick(competitors);
    const industry = pick(industries);
    const intentScore = int(40, 100);
    const fitScore = int(40, 100);
    const hasEmail = rand() < 0.6;
    const createdAt = new Date(now - i * 1_000);

    const excerpt = pick([
      `Any recommendations for ${keyword}? We keep running into ${pain}.`,
      `Thinking about moving off ${competitor} — anyone found something better for ${keyword}?`,
      `Our ${industry} team is struggling with ${pain}. How are others handling this?`,
      `Looking for a tool for ${keyword}. Budget is flexible if it actually works.`,
    ]);
    const reason = pick([
      `Actively looking for ${keyword} — strong match for ${business.name}.`,
      `Frustrated with ${competitor}; ${business.name} is a direct alternative.`,
      `Describes ${pain}, which ${business.name} solves.`,
      `${industry} company in your ICP asking about ${keyword}.`,
    ]);
    const pitch = feature ? `${business.name} handles ${lower(feature)}` : `${business.name} was built for exactly this`;

    return {
      id: `mock-${business.id.slice(0, 8)}-${i}`,
      businessId: business.id,
      runId: null,
      platform,
      personName: `${first} ${last}`,
      username,
      profileUrl: null,
      role: pick(roles),
      company,
      companyDomain: domain,
      location: pick(locations),
      email: hasEmail ? `${first.toLowerCase()}@${domain}` : null,
      emailSource: hasEmail ? pick(["post", "website", "hunter"] as const) : null,
      emailConfidence: hasEmail ? int(60, 98) : null,
      postUrl: postUrlFor(platform, username, i),
      postExcerpt: excerpt,
      postedAt: createdAt,
      intentScore,
      fitScore,
      score: Math.round((intentScore + fitScore) / 2),
      reason,
      status: "new" as const,
      source: "web" as const,
      screenshotNote: null,
      drafts: {
        replyComment: `Hey ${first}, ${pitch} — happy to share how other ${industry} teams deal with ${pain}.`,
        directMessage: `Hi ${first}! Saw your post about ${keyword}. ${pitch}. Worth a quick look for ${company}?`,
        coldEmail: hasEmail
          ? {
              subject: `${keyword} at ${company}`,
              body: `Hi ${first},\n\nNoticed you mentioned ${pain}. ${pitch}, and teams switching from ${competitor} usually see results in the first week.\n\nOpen to a 10-minute chat?\n\nCheers`,
            }
          : null,
      },
      createdAt,
    } satisfies Lead;
  }).sort((a, b) => b.score - a.score);
}
