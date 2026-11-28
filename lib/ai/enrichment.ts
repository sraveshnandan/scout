import "server-only";

import * as cheerio from "cheerio";
import { cleanDomain } from "@/lib/ai/tools/find-email";
import { fetchHtml } from "@/lib/ai/crawler";
import {
  BOT_UA,
  cached,
  getJson,
  log,
  throttle,
  type ToolContext,
} from "@/lib/ai/tools/shared";

/**
 * Phase 4: Signal-Stacking & B2B Profile De-Anonymization
 *
 * Converts anonymous social usernames (e.g. u/alex_dev, @founder_x) into
 * verified decision-makers with company domains, roles, and work emails.
 */

export type EnrichedProfile = {
  personName: string | null;
  role: string | null;
  company: string | null;
  companyDomain: string | null;
  email: string | null;
  deanonTrail: string | null;
};

export type BioSignals = {
  externalLinks: string[];
  githubUser: string | null;
  linkedinSlug: string | null;
  detectedRole: string | null;
  detectedCompany: string | null;
  detectedDomain: string | null;
};

const GITHUB_URL_RE = /https?:\/\/(?:www\.)?github\.com\/([a-zA-Z0-9_\-]+)(?:\/|$|\?)/i;
const LINKEDIN_URL_RE = /https?:\/\/(?:www\.)?linkedin\.com\/in\/([a-zA-Z0-9_\-]+)(?:\/|$|\?)/i;
const SUBSTACK_URL_RE = /https?:\/\/([a-zA-Z0-9_\-]+)\.substack\.com/i;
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

/**
 * Scans text and bio for external links and professional identity signals.
 */
export function extractBioSignals(text: string): BioSignals {
  const externalLinks: string[] = [];
  let githubUser: string | null = null;
  let linkedinSlug: string | null = null;
  let detectedDomain: string | null = null;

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

    if (!detectedDomain && SUBSTACK_URL_RE.test(url)) {
      const subMatch = url.match(SUBSTACK_URL_RE);
      if (subMatch) detectedDomain = `${subMatch[1]}.substack.com`;
    }
  }

  // Detect role
  let detectedRole: string | null = null;
  for (const pattern of ROLE_PATTERNS) {
    const match = text.match(pattern);
    if (match) {
      detectedRole = match[0].trim();
      break;
    }
  }

  // Detect company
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

  // Detect company domain from links or text
  if (!detectedDomain) {
    for (const link of externalLinks) {
      const domain = cleanDomain(link);
      if (domain) {
        detectedDomain = domain;
        break;
      }
    }
  }

  return {
    externalLinks,
    githubUser,
    linkedinSlug,
    detectedRole,
    detectedCompany,
    detectedDomain,
  };
}

type GitHubUserProfile = {
  name?: string | null;
  company?: string | null;
  blog?: string | null;
  bio?: string | null;
  email?: string | null;
  location?: string | null;
};

/**
 * Resolves a GitHub username to person identity:
 * name, company, company website/domain, email, bio.
 */
export async function resolveGitHubUser(
  ctx: ToolContext,
  username: string
): Promise<GitHubUserProfile | null> {
  const user = username.replace(/^@/, "").trim();
  if (!user) return null;

  return cached(ctx, `gh_user:${user.toLowerCase()}`, null as GitHubUserProfile | null, async () => {
    const token = process.env.GITHUB_TOKEN;
    await throttle("api.github.com", token ? 1_000 : 4_000, ctx.signal);

    try {
      const data = await getJson<GitHubUserProfile>(`https://api.github.com/users/${encodeURIComponent(user)}`, {
        signal: ctx.signal,
        headers: {
          accept: "application/vnd.github+json",
          "user-agent": BOT_UA,
          "x-github-api-version": "2022-11-28",
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
      });

      return {
        name: data?.name?.trim() || null,
        company: data?.company?.trim().replace(/^@/, "") || null,
        blog: cleanDomain(data?.blog) || null,
        bio: data?.bio?.trim() || null,
        email: data?.email?.toLowerCase().trim() || null,
        location: data?.location?.trim() || null,
      };
    } catch (err) {
      if (ctx.signal?.aborted) throw err;
      log("enrichment", `GitHub profile fetch failed for ${user}`, err);
      return null;
    }
  });
}

/**
 * Inspects a personal or company website to extract author/company metadata.
 */
export async function inspectLinkedSite(
  ctx: ToolContext,
  domain: string
): Promise<{ siteName: string | null; author: string | null } | null> {
  const d = cleanDomain(domain);
  if (!d) return null;

  return cached(ctx, `site_meta:${d}`, null, async () => {
    try {
      await throttle(d, 2_000, ctx.signal);
      const res = await fetchHtml(`https://${d}`, ctx.signal);
      const $ = cheerio.load(res.html);

      const ogSiteName = $('meta[property="og:site_name"]').attr("content")?.trim() || null;
      const author =
        $('meta[name="author"]').attr("content")?.trim() ||
        $('meta[property="article:author"]').attr("content")?.trim() ||
        null;

      const title = $("title").first().text().trim();
      const siteName = ogSiteName || (title ? title.split(/[|\-–]/)[0].trim() : null);

      return { siteName, author };
    } catch {
      return null;
    }
  });
}

/**
 * Builds a clear, human-readable de-anonymization trail string.
 * Example: `u/alex_dev → Alex Mercer (CTO @ FinScale) → alex@finscale.io`
 */
export function buildDeanonTrail(params: {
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

  // Format initial handle (e.g. u/alex_dev or @alex_dev)
  const isReddit = params.platform === "reddit" || rawUser.startsWith("u/");
  const handle = isReddit
    ? rawUser.startsWith("u/")
      ? rawUser
      : `u/${rawUser}`
    : rawUser.startsWith("@")
      ? rawUser
      : `@${rawUser}`;

  // Formulate the resolved persona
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

  // If no persona was identified beyond the handle, no de-anonymization trail exists
  if (!persona && !params.email) return null;

  const parts = [handle];
  if (persona) parts.push(persona);
  if (params.email) parts.push(params.email);

  // Return the trail only if we successfully resolved at least one step beyond the username
  return parts.length >= 2 ? parts.join(" → ") : null;
}

/**
 * Main enrichment pipeline:
 * Stacks signals from post text, bio links, GitHub profiles, and linked domains
 * to de-anonymize the author into a verified decision-maker.
 */
export async function deAnonymizeLead(
  ctx: ToolContext,
  lead: {
    username?: string | null;
    personName?: string | null;
    role?: string | null;
    company?: string | null;
    companyDomain?: string | null;
    email?: string | null;
    platform: string;
    publicText?: string | null;
  }
): Promise<EnrichedProfile> {
  let personName = lead.personName ?? null;
  let role = lead.role ?? null;
  let company = lead.company ?? null;
  let companyDomain = cleanDomain(lead.companyDomain);
  let email = lead.email ?? null;

  const text = lead.publicText ?? "";
  const signals = extractBioSignals(text);

  // Adopt text signals if missing
  if (!role && signals.detectedRole) role = signals.detectedRole;
  if (!company && signals.detectedCompany) company = signals.detectedCompany;
  if (!companyDomain && signals.detectedDomain) companyDomain = signals.detectedDomain;

  // Step 1 & 2: If we have a GitHub link or handle, resolve it
  if (signals.githubUser) {
    const gh = await resolveGitHubUser(ctx, signals.githubUser);
    if (gh) {
      if (!personName && gh.name) personName = gh.name;
      if (!company && gh.company) company = gh.company;
      if (!companyDomain && gh.blog) companyDomain = gh.blog;
      if (!email && gh.email) email = gh.email;

      if (!role && gh.bio) {
        const ghSignals = extractBioSignals(gh.bio);
        if (ghSignals.detectedRole) role = ghSignals.detectedRole;
      }
    }
  }

  // Step 3: Inspect linked company domain for site name / author if still missing
  if (companyDomain && (!company || !personName)) {
    const site = await inspectLinkedSite(ctx, companyDomain);
    if (site) {
      if (!company && site.siteName) company = site.siteName;
      if (!personName && site.author) personName = site.author;
    }
  }

  // Build the trail
  const deanonTrail = buildDeanonTrail({
    username: lead.username,
    personName,
    role,
    company,
    companyDomain,
    email,
    platform: lead.platform,
  });

  return {
    personName,
    role,
    company,
    companyDomain,
    email,
    deanonTrail,
  };
}
