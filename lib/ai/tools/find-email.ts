import "server-only";
import * as cheerio from "cheerio";
import type { EmailSource } from "@/db/schema";
import { fetchPageTool } from "@/lib/ai/tools/fetch-page";
import { cached, getJson, log, type ToolContext } from "@/lib/ai/tools/shared";

export type EmailLeadInput = {
  personName?: string | null;
  companyDomain?: string | null;
  /** Post text + author bio, as found publicly. */
  publicText?: string | null;
};

export type EmailHit = {
  email: string;
  source: EmailSource;
  /** 0-100 */
  confidence: number;
  /** A shared inbox (hello@, contact@…) rather than the person's own address. */
  isCompanyEmail: boolean;
};

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24}/gi;
const GENERIC = /^(hello|hi|contact|sales|info|team|founders?|support|help|enquiries|inquiries|business|partners?)$/i;
const JUNK = /^(no-?reply|donotreply|mailer-daemon|postmaster|abuse|privacy|legal|security|dmca|unsubscribe|jobs|careers)$/i;
const JUNK_DOMAIN = /(example\.(com|org)|sentry|wixpress|domain\.com|email\.com|yourcompany|test\.com|\.(png|jpe?g|gif|svg|webp)$)/i;
const NOT_COMPANY_DOMAIN = /(^|\.)(gmail|googlemail|yahoo|outlook|hotmail|icloud|proton(mail)?|reddit|ycombinator|bsky|github|x|twitter|linkedin|medium|substack|youtube|facebook|instagram)\.[a-z.]+$/i;

function emailsIn(text: string) {
  const found = new Set<string>();
  for (const m of text.matchAll(EMAIL_RE)) {
    const email = m[0].toLowerCase().replace(/\.+$/, "");
    const [local, domain] = email.split("@");
    if (JUNK.test(local) || JUNK_DOMAIN.test(domain) || /^\d+x$/.test(local)) continue;
    found.add(email);
  }
  return [...found];
}

function nameParts(name?: string | null) {
  return (name ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z]+/)
    .filter((p) => p.length >= 2);
}

function matchesName(email: string, parts: string[]) {
  const local = email.split("@")[0].replace(/[^a-z]/g, "");
  return parts.length > 0 && parts.some((p) => local.includes(p));
}

export function cleanDomain(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const host = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw.trim()}`).hostname.replace(/^www\./, "").toLowerCase();
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) || NOT_COMPANY_DOMAIN.test(host)) return null;
    return host;
  } catch {
    return null;
  }
}

/**
 * find_email(lead) — never guesses. Stops at the first hit:
 *   1. an address publicly written in the post / author bio
 *   2. /contact, /about, /team on the company's domain (mailto: + visible), same domain only
 *   3. Hunter.io Email Finder, only if HUNTER_API_KEY is set
 */
export async function findEmail(ctx: ToolContext, lead: EmailLeadInput): Promise<EmailHit | null> {
  const parts = nameParts(lead.personName);
  const domain = cleanDomain(lead.companyDomain);

  // 1. Public post text / bio
  const inPost = emailsIn(lead.publicText ?? "");
  if (inPost.length) {
    const own = inPost.find((e) => matchesName(e, parts));
    const email = own ?? inPost[0];
    const generic = GENERIC.test(email.split("@")[0]);
    return { email, source: "post", confidence: own ? 90 : generic ? 60 : 75, isCompanyEmail: generic };
  }

  if (!domain) return null;

  // 2. Company website
  try {
    const hit = await cached(ctx, `find_email_site:${domain}`, [] as string[], async () => {
      const found = new Set<string>();
      for (const path of ["/contact", "/about", "/team"]) {
        const [page] = await fetchPageTool(ctx, `https://${domain}${path}`, { keepHtml: true });
        if (!page) continue;
        const mailtos: string[] = [];
        if (page.html) {
          const $ = cheerio.load(page.html);
          $('a[href^="mailto:"]').each((_, a) => {
            mailtos.push(decodeURIComponent(($(a).attr("href") ?? "").slice(7).split("?")[0]));
          });
        }
        for (const e of emailsIn([...mailtos, page.text].join("\n"))) {
          const d = e.split("@")[1];
          if (d === domain || d.endsWith(`.${domain}`)) found.add(e);
        }
      }
      return [...found];
    });

    const personal = hit.find((e) => matchesName(e, parts));
    if (personal) return { email: personal, source: "website", confidence: 80, isCompanyEmail: false };
    const generic = hit.find((e) => GENERIC.test(e.split("@")[0]));
    if (generic) return { email: generic, source: "website", confidence: 45, isCompanyEmail: true };
  } catch (err) {
    if (ctx.signal?.aborted) throw err;
    log("find_email", `website lookup failed for ${domain}`, err);
  }

  // 3. Hunter.io (optional)
  const key = process.env.HUNTER_API_KEY;
  if (key && parts.length >= 2) {
    const first = parts[0];
    const last = parts[parts.length - 1];
    const result = await cached(ctx, `find_email_hunter:${domain}:${first}:${last}`, null as EmailHit | null, async () => {
      const params = new URLSearchParams({ domain, first_name: first, last_name: last, api_key: key });
      const data = await getJson<{ data?: { email?: string | null; score?: number | null } }>(
        `https://api.hunter.io/v2/email-finder?${params}`,
        { signal: ctx.signal }
      );
      const email = data.data?.email?.toLowerCase();
      if (!email) return null;
      return { email, source: "hunter" as const, confidence: Math.max(0, Math.min(100, data.data?.score ?? 50)), isCompanyEmail: false };
    });
    if (result) return result;
  }

  return null;
}
